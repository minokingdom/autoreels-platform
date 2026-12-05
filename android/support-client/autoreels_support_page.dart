import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show FilteringTextInputFormatter;
import 'package:http/http.dart' as http;
import 'package:flutter_hbb/common.dart';
import 'package:flutter_hbb/models/platform_model.dart';
import 'package:flutter_hbb/mobile/pages/server_page.dart';

class AutoReelsSupportPage extends StatefulWidget {
  const AutoReelsSupportPage({super.key});
  @override
  State<AutoReelsSupportPage> createState() => _SupportState();
}

class _SupportState extends State<AutoReelsSupportPage> with WidgetsBindingObserver {
  static final endpoint = Uri.https('autoreelsmaker.kr', '/api/account', {'action':'support-android'});
  static const supportHost = '35.76.148.202';
  final codeInput = TextEditingController();
  String? previousCode, retryNonce;
  Map<String,String>? request;
  String agent = '', stage = '', notice = '통화 중인 상담원이 알려 준 접속번호 8자리를 입력해 주세요.';
  bool consented = false, linked = false, busy = false, checking = false, ending = false;
  Timer? timer;
  DateTime? lastSeen;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => check());
    timer = Timer.periodic(const Duration(seconds: 4), (_) => check());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) check();
  }

  @override
  void dispose() {
    timer?.cancel();
    codeInput.dispose();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<Map> call(String op, Map<String,String> ctx, [String? peer, String? sharing]) async {
    final response = await http.post(endpoint, headers:{'Content-Type':'application/json'},
      body:jsonEncode({...ctx,'op':op,if(peer != null) 'peer':peer,if(sharing != null) 'sharing':sharing})).timeout(const Duration(seconds:8));
    if (op == 'redeem-code' && [400,409,429].contains(response.statusCode)) {
      final error = jsonDecode(utf8.decode(response.bodyBytes));
      throw FormatException(error['message'] ?? '번호를 확인해 주세요.');
    }
    if (response.statusCode == 409) throw const FormatException('지원 요청이 종료됐거나 연결 시간이 지났습니다.');
    if (response.statusCode != 200) throw Exception('서버 연결을 다시 시도해 주세요.');
    return jsonDecode(utf8.decode(response.bodyBytes)) as Map;
  }

  Future<void> enterCode() async {
    final code = codeInput.text.trim();
    if (busy || code.length != 8) return;
    if (previousCode != code || retryNonce == null) {
      final random = Random.secure();
      retryNonce = List.generate(32, (_) => random.nextInt(256).toRadixString(16).padLeft(2,'0')).join();
      previousCode = code;
    }
    FocusScope.of(context).unfocus();
    setState(() {busy = true;});
    try {
      final result = await call('redeem-code',{'code':code,'nonce':retryNonce!});
      request = {'id':result['id'] as String,'token':retryNonce!};
      agent = result['operator'] as String;
      stage = result['stage'] as String;
      codeInput.clear();
      previousCode = retryNonce = null;
      notice = '상담원이 내 화면을 보면서 필요한 버튼을 직접 눌러 제작을 도와드려요.';
    } on FormatException catch(e) { notice = e.message; }
    catch (_) { notice = '번호를 확인하지 못했습니다. 다시 시도해 주세요.'; }
    finally { if (mounted) setState(() {busy = false;}); }
  }

  Future<void> stop(String message) async {
    final wasConsented = consented;
    consented = false;
    linked = false;
    request = null;
    agent = '';
    notice = message;
    await gFFI.invokeMethod('autoreels_touch_consent',false);
    if (wasConsented || gFFI.serverModel.isStart) await gFFI.serverModel.stopService();
  }

  bool current(Map<String,String> ctx) => mounted && !ending && identical(request,ctx);

  Future<String?> onlinePeer(Map<String,String> ctx) async {
    final host = await bind.mainGetOption(key:'custom-rendezvous-server');
    final id = (await bind.mainGetMyId()).replaceAll(' ','');
    if (!current(ctx) || host != supportHost || !RegExp(r'^[0-9]{6,16}$').hasMatch(id)) return null;
    // RustDesk sends OnlineRequest to this rendezvous server and returns the
    // actual online IDs via callback_query_onlines. Query only this handset.
    const event = 'callback_query_onlines';
    const handler = 'autoreels_attended_self_online';
    final reply = Completer<bool>();
    platformFFI.registerEventHandler(event,handler,(data) async {
      if (reply.isCompleted || !current(ctx)) return;
      if (data['onlines'] == id && data['offlines'] == '') reply.complete(true);
      if (data['offlines'] == id && data['onlines'] == '') reply.complete(false);
    });
    try {
      await bind.queryOnlines(ids:[id]);
      final online = await reply.future.timeout(const Duration(seconds:4),onTimeout:() => false);
      return online && current(ctx) ? id : null;
    } finally {
      platformFFI.unregisterEventHandler(event,handler);
    }
  }

  Future<void> check() async {
    if (!mounted || busy || ending || checking) return;
    checking = true;
    Map<String,String>? observed;
    try {
      final raw = await gFFI.invokeMethodWithResult<dynamic>('autoreels_handoff');
      if (raw is Map && raw['id'] is String && raw['token'] is String) {
        if (consented) await stop('이전 화면 공유가 종료되었습니다.');
        request = {'id':raw['id'], 'token':raw['token']};
        agent = '';
      }
      final ctx = request;
      if (ctx == null) return;
      observed = ctx;
      if (consented) {
        final model = gFFI.serverModel;
        String? registeredPeer;
        final viewers = model.clients.where((c) => c.authorized && !c.disconnected && !c.isFileTransfer && !c.isViewCamera && !c.isTerminal && c.portForward.isEmpty);
        if (model.isStart && model.mediaOk && (!linked || viewers.isEmpty)) {
          registeredPeer = await onlinePeer(ctx);
          if (!current(ctx)) return;
          if (!model.isStart || !model.mediaOk) registeredPeer = null;
        }
        if (linked) {
          var sharing = registeredPeer == null ? 'waiting' : 'ready';
          if (model.isStart && model.mediaOk && viewers.isNotEmpty) {
            sharing = model.inputOk && viewers.any((c) => c.keyboard) ? 'touch' : 'screen';
          }
          await call('status',ctx,null,sharing);
        } else {
          await call('inspect',ctx);
        }
        if (!current(ctx)) return;
        final renewed = await gFFI.invokeMethodWithResult<dynamic>('autoreels_renew');
        if (!current(ctx)) return;
        if (renewed != true) throw const FormatException('지원 시간이 지나 연결을 종료했습니다.');
        lastSeen = DateTime.now();
        if (!linked && registeredPeer != null && model.isStart && model.mediaOk) {
          await call('link',ctx,registeredPeer,'ready');
          if (!current(ctx)) return;
          linked = true;
        }
      } else {
        final details = await call('inspect',ctx);
        if (!current(ctx) || consented) return;
        if (agent.isEmpty) notice = '상담원이 내 화면을 보면서 필요한 버튼을 직접 눌러 제작을 도와드려요.';
        agent = details['operator'] as String;
        stage = details['stage'] as String;
      }
    } on FormatException catch(e) {
      if (observed != null && current(observed)) await stop(e.message);
    } catch (_) {
      if (observed == null || !current(observed)) return;
      if (consented && lastSeen != null && DateTime.now().difference(lastSeen!) > const Duration(seconds:30)) {
        await stop('서버 연결이 끊겨 화면 공유를 종료했습니다.');
      } else if (!consented) {
        notice = '지원 요청을 확인하는 중입니다. 인터넷 연결을 확인해 주세요.';
      }
    } finally {
      checking = false;
      if (mounted) setState(() {});
    }
  }

  Future<void> link() async {
    final ctx = request;
    if (ctx == null || busy || consented || ending) return;
    setState(() { busy = true; });
    try {
      final details = await call('inspect',ctx);
      if (!current(ctx)) return;
      final server = details['server'] as Map;
      // Only the signed-in studio can select a ticket. The app accepts a single service host.
      if (server['host'] != supportHost || !RegExp(r'^[A-Za-z0-9+/]{43}=$').hasMatch(server['key'] as String)) {
        throw const FormatException('지원 서버를 확인할 수 없습니다.');
      }
      await bind.mainSetLocalOption(key:'disable-floating-window',value:'Y');
      await bind.mainSetOption(key:'enable-file-transfer',value:'N');
      await bind.mainSetOption(key:'approve-mode',value:'click');
      await setServerConfig(null,null,ServerConfig(idServer:server['host'],key:server['key']));
      if (!current(ctx)) return;
      await call('consent',ctx);
      if (!current(ctx)) return;
      await gFFI.invokeMethod('autoreels_touch_consent',true);
      if (!current(ctx)) {
        await gFFI.invokeMethod('autoreels_touch_consent',false);
        return;
      }
      consented = true;
      lastSeen = DateTime.now();
      notice = '휴대폰에서 화면 공유와 터치 권한을 확인한 뒤 담당 상담원의 연결을 수락해 주세요.';
    } on FormatException catch(e) {
      if (current(ctx)) await stop(e.message);
    } catch (_) {
      notice = '기기를 연결하지 못했습니다. 잠시 후 다시 눌러 주세요.';
    } finally {
      busy = false;
      if (mounted) setState(() {});
    }
  }

  Future<void> end() async {
    final ctx = request;
    if (ctx == null || ending) return;
    ending = true;
    try {
      await stop('화면 공유를 종료했습니다.');
      await call('end',ctx);
    } catch (_) {
      notice = '휴대폰 공유를 종료했습니다. 스튜디오에서 접수 종료를 확인해 주세요.';
    } finally {
      ending = false;
      if (mounted) setState(() {});
    }
  }

  // 스튜디오 공통 토큰(public/assets/design-system.css, 어두운 화면 값)과 같은 색·모서리
  static const _bg = Color(0xff141518), _card = Color(0xff202329), _raised = Color(0xff2c2f37);
  static const _line = Color(0x1affffff), _lineStrong = Color(0xff525252), _focus = Color(0xff6d9cfe);
  static const _text = Colors.white, _sub = Color(0xff9e9e9e), _primary = Color(0xffa1caff), _onPrimary = Color(0xff111111);
  static const _positive = Color(0xff90ca90);
  static final _control = BorderRadius.circular(10);

  ButtonStyle get _primaryButton => ElevatedButton.styleFrom(
    backgroundColor:_primary, foregroundColor:_onPrimary, elevation:0, minimumSize:const Size(0,52),
    disabledBackgroundColor:_raised, disabledForegroundColor:_sub,
    shape:RoundedRectangleBorder(borderRadius:_control),
    textStyle:const TextStyle(fontWeight:FontWeight.w600,fontSize:16));

  @override
  Widget build(BuildContext context) {
    final ready = !consented && agent.isNotEmpty;
    return Scaffold(
      backgroundColor: _bg,
      appBar: AppBar(backgroundColor:_bg, foregroundColor:_text, elevation:0, scrolledUnderElevation:0,
        shape:const Border(bottom:BorderSide(color:_line)),
        title: Row(children:[const Icon(Icons.smart_display_outlined,color:Color(0xffffca68),size:22), const SizedBox(width:8),
          Expanded(child:Text(consented && agent.isNotEmpty ? '$agent 상담원' : '오토릴스메이커',
            maxLines:1,overflow:TextOverflow.ellipsis,style:const TextStyle(fontWeight:FontWeight.w600,fontSize:16)))]),
        actions:[if(consented) Padding(padding:const EdgeInsets.only(right:8),child:OutlinedButton(onPressed:ending ? null : end,
          style:OutlinedButton.styleFrom(foregroundColor:_text,backgroundColor:_raised,side:const BorderSide(color:_line),shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(6))),
          child:const Text('지원 종료',style:TextStyle(fontWeight:FontWeight.w600))))]),
      body: SafeArea(child: consented ? ServerPage() : LayoutBuilder(
        builder:(context,constraints) => SingleChildScrollView(
          keyboardDismissBehavior:ScrollViewKeyboardDismissBehavior.onDrag,
          child:ConstrainedBox(constraints:BoxConstraints(minHeight:constraints.maxHeight),
            child:Align(alignment:Alignment.bottomCenter,child:Container(
          width:double.infinity, padding:const EdgeInsets.fromLTRB(20,20,20,24),
          decoration:const BoxDecoration(color:_card,borderRadius:BorderRadius.vertical(top:Radius.circular(20)),border:Border(top:BorderSide(color:_lineStrong))),
          child:Column(crossAxisAlignment:CrossAxisAlignment.start, mainAxisSize:MainAxisSize.min, children:[
            const Text('제작 도움받기',style:TextStyle(color:_text,fontSize:20,fontWeight:FontWeight.w700)),
            if(agent.isNotEmpty) Padding(padding:const EdgeInsets.only(top:10),child:Container(
              padding:const EdgeInsets.symmetric(horizontal:10,vertical:5),
              decoration:BoxDecoration(color:_raised,border:Border.all(color:_line),borderRadius:BorderRadius.circular(999)),
              child:Row(mainAxisSize:MainAxisSize.min,children:[
                Container(width:7,height:7,decoration:const BoxDecoration(color:_positive,shape:BoxShape.circle)),
                const SizedBox(width:7),
                Flexible(child:Text('$agent 상담원 · $stage',style:const TextStyle(color:_text,fontSize:13,fontWeight:FontWeight.w500))),
              ]))),
            const SizedBox(height:10),
            Text(notice,style:const TextStyle(color:_sub,height:1.6,fontSize:15)),
            if(request == null) ...[
              const SizedBox(height:16),
              const Text('상담원 접속번호',style:TextStyle(color:_sub,fontSize:12)),
              const SizedBox(height:6),
              TextField(controller:codeInput,maxLength:8,keyboardType:TextInputType.number,textAlign:TextAlign.center,
                inputFormatters:[FilteringTextInputFormatter.digitsOnly],onChanged:(_) => setState(() {}),
                onSubmitted:(_) => enterCode(),cursorColor:_primary,
                style:const TextStyle(color:_text,fontSize:22,fontWeight:FontWeight.w600,letterSpacing:4),
                decoration:InputDecoration(hintText:'0000 0000',counterText:'',filled:true,fillColor:_raised,
                  hintStyle:const TextStyle(color:_sub,letterSpacing:4),
                  contentPadding:const EdgeInsets.symmetric(vertical:16,horizontal:14),
                  enabledBorder:OutlineInputBorder(borderRadius:_control,borderSide:const BorderSide(color:_line)),
                  focusedBorder:OutlineInputBorder(borderRadius:_control,borderSide:const BorderSide(color:_focus,width:1.5)))),
              const SizedBox(height:12),
              SizedBox(width:double.infinity,child:ElevatedButton(style:_primaryButton,
                onPressed:busy || codeInput.text.length != 8 ? null : enterCode,child:const Text('상담원 확인'))),
            ],
            if(ready) ...[
              const SizedBox(height:18),
              SizedBox(width:double.infinity,child:ElevatedButton(style:_primaryButton,
                onPressed:busy ? null : link, child:const Text('화면 공유와 터치 허용'))),
            ],
          ])),
        ))),
      )),
    );
  }
}
