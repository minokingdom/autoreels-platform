'use strict';
// 포트원(PortOne) V2 정기결제(빌링키) 서버 클라이언트
//  - 카드 · 카카오페이 · 토스페이 · 네이버페이 정기결제를 공통 API로 처리
//  1) GET  /billing-keys/{billingKey}            발급된 빌링키 검증(상태·결제수단·고객 일치)
//  2) POST /payments/{paymentId}/billing-key     빌링키로 즉시/정기 결제 승인
//  3) POST /payments/{paymentId}/cancel          결제 취소(환불)
const { portoneConfig } = require('./config');

class PortOneError extends Error {
  constructor(code, message, status = 502, details = null) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function clean(v) {
  return String(v == null ? '' : v).trim();
}

function ymdKst(d = new Date()) {
  return new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
}

function createPortOne(fetchImpl = globalThis.fetch) {
  const cfg = portoneConfig();

  async function request(method, path, body, code, fallbackMessage) {
    if (!cfg.apiSecret) {
      throw new PortOneError('PORTONE_NOT_CONFIGURED', '간편결제 설정이 아직 준비되지 않았습니다.', 503);
    }
    let response;
    try {
      response = await fetchImpl(`${cfg.apiUrl}${path}`, {
        method,
        headers: {
          Authorization: `PortOne ${cfg.apiSecret}`,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(20000)
      });
    } catch (e) {
      // 응답을 받지 못한 통신 장애는 이중 결제를 막기 위해 unknown으로 표시
      throw new PortOneError('PORTONE_NETWORK_UNKNOWN', '결제사와 통신이 끊겼습니다.', 502, { unknown: true });
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg = clean(payload.message) || fallbackMessage;
      const errType = clean(payload.type || payload.code) || code;
      throw new PortOneError(code, msg, response.status >= 500 ? 502 : 409, {
        resultCd: errType,
        resultMsg: msg,
        httpStatus: response.status,
        unknown: response.status >= 500
      });
    }
    return payload;
  }

  async function getBillingKey(billingKey) {
    const key = clean(billingKey);
    if (!key || key.length > 200) {
      throw new PortOneError('PORTONE_BILLING_KEY_INVALID', '결제 수단 인증 정보가 올바르지 않습니다.', 400);
    }
    const data = await request('GET', `/billing-keys/${encodeURIComponent(key)}`, null, 'PORTONE_BILLING_KEY_LOOKUP_FAILED', '등록된 결제 수단을 확인하지 못했습니다.');
    if (clean(data.status) && clean(data.status) !== 'ISSUED') {
      throw new PortOneError('PORTONE_BILLING_KEY_INACTIVE', '사용할 수 없는 결제 수단입니다. 다시 등록해 주세요.', 409, { status: data.status });
    }
    const method = (Array.isArray(data.methods) && data.methods[0]) || data.method || {};
    const card = method.card || {};
    const easyPay = method.provider || method.easyPayProvider || '';
    const rawNum = clean(card.number || '');
    const digits = rawNum.replace(/\D/g, '');
    const cardLast4 = digits.length >= 4 ? digits.slice(-4) : '';
    const easyLabel = {
      KAKAOPAY: '카카오페이',
      TOSSPAY: '토스페이',
      NAVERPAY: '네이버페이'
    }[clean(easyPay).toUpperCase()] || '';
    const issuer = clean(easyLabel || card.issuer || card.name || method.type || '간편결제').slice(0, 60);
    const customerId = clean(data.customer && data.customer.id);
    return { billingKey: key, cardLast4, issuer, customerId, raw: data };
  }

  async function chargeBillingKey({ billingKey, paymentId, orderName, amount, customer }) {
    const body = {
      billingKey: clean(billingKey),
      orderName: clean(orderName) || '오토릴스메이커 정기구독',
      amount: { total: Number(amount) },
      currency: 'KRW',
      ...(customer ? { customer } : {})
    };
    let data;
    try {
      data = await request('POST', `/payments/${encodeURIComponent(clean(paymentId))}/billing-key`, body, 'PORTONE_CHARGE_FAILED', '결제 승인에 실패했습니다.');
    } catch (e) {
      if (e instanceof PortOneError && e.details && !e.details.unknown && e.details.resultCd) {
        return { approved: false, resultCd: e.details.resultCd, message: e.details.resultMsg || e.message };
      }
      throw e;
    }
    const payment = data.payment || data;
    const trxId = clean(payment.pgTxId || payment.id || paymentId);
    const paidAt = payment.paidAt ? new Date(payment.paidAt) : new Date();
    const trxDate = Number.isFinite(paidAt.getTime()) ? ymdKst(paidAt) : ymdKst(new Date());
    return { approved: true, trxId, trxDate, raw: data };
  }

  async function cancelPayment({ paymentId, amount, reason }) {
    const body = {
      reason: clean(reason) || '사용자 요청 환불',
      ...(Number.isFinite(Number(amount)) && Number(amount) > 0 ? { amount: Number(amount) } : {})
    };
    return request('POST', `/payments/${encodeURIComponent(clean(paymentId))}/cancel`, body, 'PORTONE_CANCEL_FAILED', '결제 취소에 실패했습니다.');
  }

  return { cfg, getBillingKey, chargeBillingKey, cancelPayment };
}

module.exports = { createPortOne, PortOneError };
