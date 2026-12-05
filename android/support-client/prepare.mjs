// Applies the attended support UI to an exact upstream RustDesk checkout.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(process.argv[2] || '.');
const here=path.dirname(fileURLToPath(import.meta.url));
const sha='95cca3f661f635b3cc85c04935fe8d96d8f432ef';
if(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==sha) throw Error('RustDesk 1.5.3 checkout required');
const kotlinFiles = new Map();
function edit(file,from,to) {
  const dest=path.join(root,file);
  let src;
  if(file.endsWith('.kt')) {
    if(!kotlinFiles.has(file)) {
      const upstream=execFileSync('git',['-C',root,'show','HEAD:'+file],{encoding:'utf8'}).replaceAll('\r\n','\n');
      kotlinFiles.set(file,{upstream,patched:upstream});
    }
    src=kotlinFiles.get(file).patched;
  } else src=fs.readFileSync(dest,'utf8').replaceAll('\r\n','\n');
  if(src.includes(to)) return;
  if(!src.includes(from)) throw Error('Unexpected upstream source: '+file);
  const next=src.replace(from,to);
  if(file.endsWith('.kt')) kotlinFiles.get(file).patched=next;
  else fs.writeFileSync(dest,next);
}
edit('flutter/android/app/build.gradle','applicationId "com.carriez.flutter_hbb"','applicationId "kr.autoreelsmaker.support"');
const manifest='flutter/android/app/src/main/AndroidManifest.xml';
edit(manifest,'android:label="RustDesk"','android:label="오토릴스 제작 도움"');
edit(manifest,'android:label="RustDesk Input"','android:label="오토릴스 터치 지원"');
edit(manifest,'<data android:scheme="rustdesk" />','<data android:scheme="autoreels-help" android:host="join" />');
edit(manifest,'android:name=".BootReceiver"\n            android:enabled="true"', 'android:name=".BootReceiver"\n            android:enabled="false"');
const resources = path.join(root,'flutter/android/app/src/main/res');
fs.copyFileSync(path.join(here,'brand_mark.xml'),path.join(resources,'drawable','autoreels_brand.xml'));
fs.copyFileSync(path.join(here,'brand_mark.xml'),path.join(resources,'drawable','floating_window.xml'));
edit(manifest,'android:icon="@mipmap/ic_launcher"','android:icon="@drawable/autoreels_brand"');
edit(manifest,'android:roundIcon="@mipmap/ic_launcher"','android:roundIcon="@drawable/autoreels_brand"');
const infoFile=path.join(root,'flutter/lib/mobile/pages/server_page.dart');
const info=fs.readFileSync(infoFile,'utf8').replaceAll('\r\n','\n');
const start=info.indexOf('    final showOneTime = serverModel.approveMode');
if(start !== -1){
  const end=info.indexOf('            ConnectionStateNotification()',start);
  if(end === -1) throw Error('Cannot locate device card status');
  fs.writeFileSync(infoFile,info.slice(0,start)+"    return PaddingCard(title: '연결 상태', child: Column(children: [\n"+info.slice(end));
}
// Screen-and-touch support does not use the shared Android/media log or transfer folders.
const serverModel='flutter/lib/models/server_model.dart';
edit(serverModel,`      if (isAndroid) {
        try {
          await AndroidDocuments.requireLogFolder();
          await showAndroidFileTransferSetup(gFFI);
        } catch (_) {
          debugPrint('Folder setup failed; continuing service startup');
        }
      }
      await checkRequestNotificationPermission();`,`      // This client does not request access to shared storage.
      await checkRequestNotificationPermission();`);

// Retain the upstream scam warning, its wording, timer and consent handlers.
const serverPage='flutter/lib/mobile/pages/server_page.dart';
edit(serverPage,`            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
                colors: [
                  Color(0xffe242bc),
                  Color(0xfff4727c),
                ],
              ),
            ),`,`            decoration: const BoxDecoration(color: Color(0xff20242b)),`);
edit(serverPage,`                SizedBox(height: 20),
                Center(
                  child: Image.asset(
                    'assets/scam.png',
                    width: 180,
                  ),
                ),
                SizedBox(height: 18),
                Text(
                  translate("scam_title"),`,`                const SizedBox(height: 16),
                Text(
                  translate("scam_title"),`);
edit(serverPage,`                      Icons.warning_amber_sharp,
                      color: Colors.white,`,`                      Icons.warning_amber_sharp,
                      color: Color(0xffffc467),`);
const kt='flutter/android/app/src/main/kotlin/com/carriez/flutter_hbb/MainActivity.kt';
edit(kt,'    override fun onCreate(savedInstanceState: Bundle?) {',`    override fun onNewIntent(newIntent: Intent) {
        super.onNewIntent(newIntent)
        setIntent(newIntent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {`);
edit(kt,'            when (call.method) {',`            when (call.method) {
                "autoreels_handoff" -> {
                    val current = intent
                    val id = current.getStringExtra("ticket")
                    val token = current.getStringExtra("handoff")
                    current.removeExtra("ticket")
                    current.removeExtra("handoff")
                    if (current.action == Intent.ACTION_VIEW && current.data?.scheme == "autoreels-help"
                        && current.data?.host == "join" && id != null && id.matches(Regex("[a-fA-F0-9-]{36}"))
                        && token != null && token.matches(Regex("[a-f0-9]{64}"))) {
                        result.success(mapOf("id" to id, "token" to token))
                    } else result.success(null)
                }`);
edit('flutter/lib/main.dart',"import 'dart:async';","import 'dart:async';\nimport 'mobile/pages/autoreels_support_page.dart';");
edit('flutter/lib/main.dart',': HomePage(),',': isAndroid ? const AutoReelsSupportPage() : HomePage(),');
const service='flutter/android/app/src/main/kotlin/com/carriez/flutter_hbb/MainService.kt';
edit(service,'const val DEFAULT_NOTIFY_TITLE = "RustDesk"', '@Volatile internal var supportTouchAllowed = false\nconst val DEFAULT_NOTIFY_TITLE = "오토릴스 제작 도움"');
edit(service,'const val DEFAULT_NOTIFY_TEXT = "Service is running"', 'const val DEFAULT_NOTIFY_TEXT = "화면 공유 서비스 실행 중"');
edit(service,'val channelName = "RustDesk Service"', 'val channelName = "오토릴스 화면 공유"');
for (const fn of ['fun rustPointerInput(kind: Int, mask: Int, x: Int, y: Int) {','fun rustKeyEventInput(input: ByteArray) {']) {
  edit(service,fn,fn+'\n        if (!supportTouchAllowed) return');
}
edit(service,'override fun onDestroy() {','override fun onDestroy() {\n        supportTouchAllowed = false');
edit(kt,'                "init_service" -> {',`                "autoreels_touch_consent" -> {
                    supportTouchAllowed = call.arguments == true
                    result.success(true)
                }
                "init_service" -> {`);
// Keep attended consent short-lived even when the Flutter UI is suspended.
edit(service,'@Volatile internal var supportTouchAllowed = false',`@Volatile internal var supportTouchAllowed = false
@Volatile internal var supportUntil = 0L
internal fun hasSupportConsent() = supportTouchAllowed && android.os.SystemClock.elapsedRealtime() < supportUntil`);
edit(kt,'supportTouchAllowed = call.arguments == true',`supportUntil = if (call.arguments == true) android.os.SystemClock.elapsedRealtime() + 30000L else 0L
                    supportTouchAllowed = call.arguments == true`);
edit(kt,'                "init_service" -> {',`                "autoreels_renew" -> {
                    val valid = hasSupportConsent()
                    if (valid) supportUntil = android.os.SystemClock.elapsedRealtime() + 30000L
                    result.success(valid)
                }
                "init_service" -> {
                    if (!hasSupportConsent()) {
                        result.success(false)
                        return@setMethodCallHandler
                    }`);
for (const fn of ['fun rustPointerInput(kind: Int, mask: Int, x: Int, y: Int) {','fun rustKeyEventInput(input: ByteArray) {']) {
  edit(service,fn+'\n        if (!supportTouchAllowed) return',fn+'\n        if (!hasSupportConsent()) return');
}
edit(service,'private fun startCapture(inVoiceCall: Boolean): Boolean {','private fun startCapture(inVoiceCall: Boolean): Boolean {\n        if (!hasSupportConsent()) return false');
edit(service,'class MainService : Service() {',`class MainService : Service() {
    private val supportLoop = Handler(Looper.getMainLooper())
    private val supportWatch = object : Runnable {
        override fun run() {
            if (!hasSupportConsent()) {
                supportTouchAllowed = false
                destroy()
                return
            }
            supportLoop.postDelayed(this, 1000)
        }
    }`);
edit(service,'override fun onCreate() {','override fun onCreate() {\n        supportLoop.postDelayed(supportWatch, 1000)');
edit(service,'override fun onDestroy() {\n        supportTouchAllowed = false','override fun onDestroy() {\n        supportLoop.removeCallbacks(supportWatch)\n        supportTouchAllowed = false');
const input='flutter/android/app/src/main/kotlin/com/carriez/flutter_hbb/InputService.kt';
fs.copyFileSync(path.join(here,'SupportTouchPulse.kt'),path.join(path.dirname(path.join(root,input)),'SupportTouchPulse.kt'));
edit(input,'class InputService : AccessibilityService() {','class InputService : AccessibilityService() {\n    private val supportPulse by lazy { SupportTouchPulse(this) }');
for(const method of ['private fun startGesture(x: Int, y: Int) {','private fun performClick(x: Int, y: Int, duration: Long) {']){
  edit(input,method,method+'\n        supportPulse.show(x, y)');
}
for(const method of ['override fun onDestroy() {','override fun onUnbind(intent: Intent?): Boolean {']){
  edit(input,method,method+'\n        supportPulse.clear()');
}
for(const [file,{upstream,patched}] of kotlinFiles) {
  const dest=path.join(root,file);
  const current=fs.readFileSync(dest,'utf8').replaceAll('\r\n','\n');
  if(current===patched) continue;
  if(current!==upstream) throw Error('Use a clean pinned source checkout for '+file);
  fs.writeFileSync(dest,patched);
}
fs.copyFileSync(path.join(here,'autoreels_support_page.dart'),path.join(root,'flutter/lib/mobile/pages/autoreels_support_page.dart'));
