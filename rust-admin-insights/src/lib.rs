//! 오토릴스메이커 관리자 대시보드 집계 (Rust → WebAssembly)
//!
//! Node 서버(`lib/server/admin-members.js`)가 회원마다 숫자 6개를 넣으면 다음을 계산합니다.
//! - 최근 30일(한국 날짜) 일별 가입 수, 오늘·어제·최근 7일·지난주 가입 수
//! - 업종 번호별 회원 수
//! - 7일 안에 끝나는 유료 이용권(무상 PRO 제외), 3일 안에 끝나는 무료 체험 — 끝나는 순으로 회원 위치 6개
//!
//! 빌드: `npm run build:admin-wasm` → `lib/server/admin-insights.wasm`
//! 외부 크레이트 없이 표준 라이브러리만 씁니다. 입력·출력은 f64 배열 하나씩입니다.

use std::cell::RefCell;

/// 회원 한 명당 입력 칸 수: [가입 시각 ms, 상태 비트, 이용권 종료 ms, 체험 종료 ms, 업종 번호, 예비]
/// 시각이 없으면 NaN.
pub const FIELDS: usize = 6;
pub const FLAG_PAID_ACTIVE: u32 = 1;
pub const FLAG_COMPLIMENTARY: u32 = 2;
pub const FLAG_TRIAL_ACTIVE: u32 = 4;

pub const DAYS: usize = 30;
pub const TOP: usize = 6;
pub const MAX_INDUSTRIES: usize = 32;

/// 출력 배치
/// [0..30) 일별 가입(오래된 날 → 오늘) | 30 오늘 | 31 어제 | 32 최근 7일 | 33 지난주
/// [34..66) 업종 번호별 회원 수
/// 66 이용권 만료 임박 수 | [67..73) 회원 위치(없으면 -1)
/// 73 체험 종료 임박 수   | [74..80) 회원 위치(없으면 -1)
pub const OUT_TODAY: usize = 30;
pub const OUT_INDUSTRY: usize = 34;
pub const OUT_EXPIRING: usize = OUT_INDUSTRY + MAX_INDUSTRIES;
pub const OUT_TRIALS: usize = OUT_EXPIRING + 1 + TOP;
pub const OUT_LEN: usize = OUT_TRIALS + 1 + TOP;

const DAY_MS: f64 = 86_400_000.0;
const KST_MS: f64 = 32_400_000.0;

thread_local! {
    static INPUT: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<[f64; OUT_LEN]> = const { RefCell::new([0.0; OUT_LEN]) };
}

/// 한국 시간 기준 날짜 번호 (1970-01-01부터 며칠째)
fn kst_day(ms: f64) -> f64 {
    ((ms + KST_MS) / DAY_MS).floor()
}

/// 지금 이후이고 `days`일 안에 끝나는지
fn ends_within(end: f64, now: f64, days: f64) -> bool {
    end.is_finite() && end > now && end - now <= days * DAY_MS
}

/// 끝나는 시각이 이른 순으로 최대 TOP명 보관 (같은 시각이면 입력 순서 유지)
struct Soonest {
    items: [(f64, usize); TOP],
    len: usize,
    count: usize,
}

impl Soonest {
    fn new() -> Self {
        Soonest { items: [(0.0, 0); TOP], len: 0, count: 0 }
    }

    fn push(&mut self, end: f64, index: usize) {
        self.count += 1;
        let mut at = self.len;
        while at > 0 && self.items[at - 1].0 > end {
            at -= 1;
        }
        if at >= TOP {
            return;
        }
        let last = if self.len < TOP { self.len } else { TOP - 1 };
        let mut i = last;
        while i > at {
            self.items[i] = self.items[i - 1];
            i -= 1;
        }
        self.items[at] = (end, index);
        if self.len < TOP {
            self.len += 1;
        }
    }

    fn write(&self, out: &mut [f64], base: usize) {
        out[base] = self.count as f64;
        for slot in 0..TOP {
            out[base + 1 + slot] = if slot < self.len { self.items[slot].1 as f64 } else { -1.0 };
        }
    }
}

/// 순수 계산 함수 (테스트용으로도 씀)
pub fn compute_into(input: &[f64], now_ms: f64, out: &mut [f64; OUT_LEN]) {
    out.fill(0.0);
    let today = kst_day(now_ms);
    let mut expiring = Soonest::new();
    let mut trials = Soonest::new();

    for (index, member) in input.chunks_exact(FIELDS).enumerate() {
        let joined = member[0];
        if joined.is_finite() {
            let offset = today - kst_day(joined);
            if (0.0..DAYS as f64).contains(&offset) {
                out[DAYS - 1 - offset as usize] += 1.0;
            }
        }

        let industry = member[4];
        if industry.is_finite() && industry >= 0.0 && (industry as usize) < MAX_INDUSTRIES {
            out[OUT_INDUSTRY + industry as usize] += 1.0;
        }

        let flags = if member[1].is_finite() { member[1] as u32 } else { 0 };
        let paid = flags & FLAG_PAID_ACTIVE != 0;
        if paid && flags & FLAG_COMPLIMENTARY == 0 && ends_within(member[2], now_ms, 7.0) {
            expiring.push(member[2], index);
        }
        if !paid && flags & FLAG_TRIAL_ACTIVE != 0 && ends_within(member[3], now_ms, 3.0) {
            trials.push(member[3], index);
        }
    }

    out[OUT_TODAY] = out[DAYS - 1];
    out[OUT_TODAY + 1] = out[DAYS - 2];
    out[OUT_TODAY + 2] = out[DAYS - 7..DAYS].iter().sum();
    out[OUT_TODAY + 3] = out[DAYS - 14..DAYS - 7].iter().sum();
    expiring.write(out, OUT_EXPIRING);
    trials.write(out, OUT_TRIALS);
}

/// 회원 `members`명 분량의 입력 칸을 준비하고 시작 위치를 돌려줍니다 (모두 NaN으로 초기화).
#[no_mangle]
pub extern "C" fn input_ptr(members: u32) -> *mut f64 {
    INPUT.with(|cell| {
        let mut input = cell.borrow_mut();
        input.clear();
        input.resize(members as usize * FIELDS, f64::NAN);
        input.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn out_len() -> u32 {
    OUT_LEN as u32
}

#[no_mangle]
pub extern "C" fn max_industries() -> u32 {
    MAX_INDUSTRIES as u32
}

/// 입력 칸에 채운 회원 `members`명을 집계하고 출력 배열 위치를 돌려줍니다.
#[no_mangle]
pub extern "C" fn compute(members: u32, now_ms: f64) -> *const f64 {
    INPUT.with(|input_cell| {
        OUTPUT.with(|output_cell| {
            let input = input_cell.borrow();
            let used = (members as usize * FIELDS).min(input.len());
            let mut out = output_cell.borrow_mut();
            compute_into(&input[..used], now_ms, &mut out);
            out.as_ptr()
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: f64 = 1_796_270_400_000.0; // 2026-12-03 12:00 KST

    fn member(joined: f64, flags: u32, sub_end: f64, trial_end: f64, industry: f64) -> [f64; FIELDS] {
        [joined, flags as f64, sub_end, trial_end, industry, 0.0]
    }

    fn run(rows: &[[f64; FIELDS]]) -> [f64; OUT_LEN] {
        let input: Vec<f64> = rows.iter().flatten().copied().collect();
        let mut out = [0.0; OUT_LEN];
        compute_into(&input, NOW, &mut out);
        out
    }

    #[test]
    fn counts_signups_by_kst_day() {
        let out = run(&[
            member(NOW, 0, f64::NAN, f64::NAN, 0.0),
            member(NOW - DAY_MS, 0, f64::NAN, f64::NAN, 0.0),
            member(NOW - 10.0 * DAY_MS, 0, f64::NAN, f64::NAN, 1.0),
            member(NOW - 40.0 * DAY_MS, 0, f64::NAN, f64::NAN, 1.0),
            member(f64::NAN, 0, f64::NAN, f64::NAN, f64::NAN),
        ]);
        assert_eq!(out[DAYS - 1], 1.0);
        assert_eq!(out[OUT_TODAY], 1.0);
        assert_eq!(out[OUT_TODAY + 1], 1.0);
        assert_eq!(out[OUT_TODAY + 2], 2.0);
        assert_eq!(out[..DAYS].iter().sum::<f64>(), 3.0);
        assert_eq!(out[OUT_INDUSTRY], 2.0);
        assert_eq!(out[OUT_INDUSTRY + 1], 2.0);
    }

    #[test]
    fn picks_soonest_endings_and_skips_complimentary() {
        let mut rows = Vec::new();
        for i in 0..8 {
            rows.push(member(NOW, FLAG_PAID_ACTIVE, NOW + (8 - i) as f64 * 0.5 * DAY_MS, f64::NAN, 0.0));
        }
        rows.push(member(NOW, FLAG_PAID_ACTIVE | FLAG_COMPLIMENTARY, NOW + DAY_MS, f64::NAN, 0.0));
        rows.push(member(NOW, FLAG_TRIAL_ACTIVE, f64::NAN, NOW + 2.0 * DAY_MS, 0.0));
        rows.push(member(NOW, FLAG_TRIAL_ACTIVE, f64::NAN, NOW + 5.0 * DAY_MS, 0.0));
        let out = run(&rows);
        assert_eq!(out[OUT_EXPIRING], 8.0);
        assert_eq!(out[OUT_EXPIRING + 1], 7.0);
        assert_eq!(out[OUT_EXPIRING + 6], 2.0);
        assert_eq!(out[OUT_TRIALS], 1.0);
        assert_eq!(out[OUT_TRIALS + 1], 9.0);
        assert_eq!(out[OUT_TRIALS + 2], -1.0);
    }

    #[test]
    fn ties_keep_input_order() {
        let end = NOW + DAY_MS;
        let out = run(&[
            member(NOW, FLAG_PAID_ACTIVE, end, f64::NAN, 0.0),
            member(NOW, FLAG_PAID_ACTIVE, end, f64::NAN, 0.0),
            member(NOW, FLAG_PAID_ACTIVE, end - 1.0, f64::NAN, 0.0),
        ]);
        assert_eq!(&out[OUT_EXPIRING + 1..OUT_EXPIRING + 4], &[2.0, 0.0, 1.0]);
    }
}
