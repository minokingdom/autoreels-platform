const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = { document: { getElementById() {} } };
vm.runInNewContext(fs.readFileSync('public/assets/app/08-web-photo.js', 'utf8'), context);

function photo(categories, coordinates, country, license = 'CC0') {
  return context.arDomesticPhotoLicense({ coordinates }, {
    Categories: { value: categories }, CountryCode: { value: country },
    LicenseShortName: { value: license }
  });
}

assert.equal(photo('Outdoor gyms in South Korea|PD-self', [], '', 'Public domain'), '퍼블릭 도메인');
assert.equal(photo('Exercise equipment', [], 'KR'), 'CC0');
assert.equal(photo('Gyms in South Korea', [], 'US'), '');
assert.equal(photo('Seoul Station|2015 in rail transport in South Korea', [{ lat: 48.84, lon: 2.37 }]), '');
assert.equal(photo('South Korea photographs taken on 2023-05-02', [], '', 'CC BY-SA 4.0'), '');
assert.equal(photo('Fitness clubs|Korean-language signs in France', []), '');
assert.equal(photo('Gyms in South Korea', [], '', 'Public domain'), '');
assert.equal(photo('Outdoor gyms in South Korea', [{lat: 51.5, lon: -0.12}]), '');
console.log('국내 촬영지와 이용 조건 검사 통과');
