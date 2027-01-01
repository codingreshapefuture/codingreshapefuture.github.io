// Test công cụ che dữ liệu: node --test "tests/*.test.js"
// Mọi dữ liệu trong file này là giả: email dùng tên miền example.*, IP thuộc dải dành cho tài liệu
// (192.0.2.0/24, 198.51.100.0/24, 2001:db8::/32), số thẻ là số thử công khai hoặc sinh theo Luhn,
// số điện thoại và CCCD là số bịa. Khoá, token được ghép lúc chạy để trong mã không có chuỗi giống khoá thật.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { redact, restore, luhnValid, TYPES } = require('../che-du-lieu/redact.js');

function b64url(obj) {
    return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

// Thêm số kiểm tra Luhn vào cuối dãy số.
function withLuhn(prefix) {
    for (let d = 0; d <= 9; d++) {
        if (luhnValid(prefix + d)) return prefix + d;
    }
    throw new Error('không tìm được số kiểm tra');
}

// PRNG có seed cố định để test lặp lại được.
function mulberry32(seed) {
    return function () {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const FAKE = {
    jwt: b64url({ alg: 'HS256', typ: 'JWT' }) + '.' + b64url({ sub: 'test-user', name: 'Nguyen Van Gia' }) + '.' + 'c2lnbmF0dXJlLWdpYS1tYW8',
    github: 'gh' + 'p_' + 'Fake' + '0'.repeat(32),
    openai: 's' + 'k-proj-' + 'FAKEfake' + '0'.repeat(24),
    anthropic: 's' + 'k-ant-api03-' + 'FAKEfake' + '0'.repeat(24),
    aws: 'AK' + 'IA' + 'IOSFODNN7EXAMPLE',
    awsSecret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCY' + 'EXAMPLEKEY',
    google: 'AI' + 'za' + 'SyFAKE' + '0'.repeat(29),
    slack: 'xo' + 'xb-' + '0'.repeat(12) + '-FAKEfakeFAKE',
    stripe: 's' + 'k_test_' + 'FAKEfake' + '0'.repeat(16),
    telegram: '123456789:' + 'AA' + 'FAKEfake' + '0'.repeat(25),
    privateKey: '-----BEGIN ' + 'RSA PRIVATE KEY-----\nMIIEfakeFAKEfakeFAKEfake\nAAAAfakeFAKEfake==\n-----END ' + 'RSA PRIVATE KEY-----'
};

function labels(out) {
    return out.text.match(/\[[A-Z_]+_\d+\]/g) || [];
}

// ---- Điều kiện phải đúng (ghi bằng lời) ----
// 1. Mỗi giá trị nhạy cảm thuộc loại đang bật đều được thay bằng nhãn [LOAI_n]; giá trị gốc không còn trong kết quả.
// 2. Cùng một giá trị (kể cả khác hoa thường ở email, khác cách viết ở số điện thoại, số thẻ) luôn cùng một nhãn;
//    giá trị khác nhau thì nhãn khác nhau; nhãn đánh số theo thứ tự xuất hiện.
// 3. Chuỗi trông giống nhưng không phải (thẻ sai Luhn, mã tỉnh CCCD sai, số phiên bản, giờ, tên file @2x)
//    không bị che.
// 4. Phần không nhạy cảm giữ nguyên từng ký tự; khôi phục bằng bảng nhãn ra lại đúng văn bản gốc.
// 5. Văn bản dài hoặc lắt léo (toàn chữ, toàn số, ký tự ngẫu nhiên) vẫn xử lý xong nhanh.

test('Luhn: số thử công khai đúng, đổi một số thì sai', () => {
    assert.equal(luhnValid('4111111111111111'), true);
    assert.equal(luhnValid('5555555555554444'), true);
    assert.equal(luhnValid('378282246310005'), true);
    assert.equal(luhnValid('4111111111111112'), false);
    assert.equal(luhnValid(''), false);
    assert.equal(luhnValid('4111-1111'), false);
});

test('ca đúng: che đủ từng loại', () => {
    const napas = withLuhn('970400000000012');
    const card19 = withLuhn('621234567890123456');
    const cases = [
        ['EMAIL', 'Gửi cho nguyen.van.a@example.com nhé', 'nguyen.van.a@example.com'],
        ['EMAIL', 'Mail: tran+test@mail.example.org.', 'tran+test@mail.example.org'],
        ['PHONE', 'Gọi 0900 000 001 giúp mình', '0900 000 001'],
        ['PHONE', 'Số +84 355 555 555', '+84 355 555 555'],
        ['PHONE', 'Hotline (+84) 988.888.001', '(+84) 988.888.001'],
        ['PHONE', 'Bàn: 024 3000 0001', '024 3000 0001'],
        ['PHONE', 'SĐT:0866666601.', '0866666601'],
        ['CCCD', 'CCCD 001099012345 cấp 2021', '001099012345'],
        ['CARD', 'Thẻ 4111 1111 1111 1111 hết hạn 12/29', '4111 1111 1111 1111'],
        ['CARD', 'MC 5555-5555-5555-4444', '5555-5555-5555-4444'],
        ['CARD', 'Amex 3782 822463 10005', '3782 822463 10005'],
        ['CARD', 'Napas ' + napas, napas],
        ['CARD', 'UnionPay ' + card19.replace(/(\d{4})(\d{4})(\d{4})(\d{4})(\d{3})/, '$1 $2 $3 $4 $5'),
            card19.replace(/(\d{4})(\d{4})(\d{4})(\d{4})(\d{3})/, '$1 $2 $3 $4 $5')],
        ['IP', 'ssh vào 192.0.2.10 rồi', '192.0.2.10'],
        ['IP', 'dải 198.51.100.0/24', '198.51.100.0'],
        ['IP', 'IPv6 2001:db8::1 và', '2001:db8::1'],
        ['IP', 'full 2001:0db8:0000:0000:0000:ff00:0042:8329', '2001:0db8:0000:0000:0000:ff00:0042:8329'],
        ['IP', 'localhost ::1 ok', '::1'],
        ['JWT', 'Authorization: Bearer ' + FAKE.jwt, FAKE.jwt],
        ['API_KEY', 'token=' + FAKE.github, FAKE.github],
        ['API_KEY', 'OPENAI_API_KEY=' + FAKE.openai, FAKE.openai],
        ['API_KEY', 'key ' + FAKE.anthropic, FAKE.anthropic],
        ['API_KEY', 'AWS_ACCESS_KEY_ID=' + FAKE.aws, FAKE.aws],
        ['API_KEY', 'aws_secret_access_key = ' + FAKE.awsSecret, FAKE.awsSecret],
        ['API_KEY', 'maps ' + FAKE.google, FAKE.google],
        ['API_KEY', 'slack ' + FAKE.slack, FAKE.slack],
        ['API_KEY', 'stripe ' + FAKE.stripe, FAKE.stripe],
        ['API_KEY', 'bot ' + FAKE.telegram, FAKE.telegram],
        ['PRIVATE_KEY', 'key:\n' + FAKE.privateKey + '\nhết', FAKE.privateKey],
        ['PASSWORD', 'postgres://app:FakePass123@db.example.com:5432/app', 'FakePass123'],
        ['PASSWORD', 'Server=db.example.com;User Id=sa;Password=NotReal#2024;', 'NotReal#2024'],
        ['PASSWORD', 'jdbc:mysql://db.example.com/x?user=u&password=GiaMao99&ssl=true', 'GiaMao99'],
        ['PASSWORD', 'DB_PASSWORD="khong that 1"', 'khong that 1']
    ];
    for (const [type, input, secret] of cases) {
        const out = redact(input);
        assert.equal(out.counts[type], 1, `${type} phải che 1 lần trong: ${input} -> ${out.text}`);
        assert.ok(!out.text.includes(secret), `còn sót ${secret}: ${out.text}`);
        assert.equal(out.map[`[${type}_1]`], secret, `bảng nhãn sai cho ${input}`);
        assert.equal(out.text, input.replace(secret, `[${type}_1]`), `chỉ được thay đúng phần nhạy cảm: ${out.text}`);
    }
});

test('private key thiếu dòng END: che tới hết văn bản', () => {
    const input = 'dán key:\n-----BEGIN ' + 'OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAfake\nAAAA';
    const out = redact(input);
    assert.equal(out.text, 'dán key:\n[PRIVATE_KEY_1]');
});

test('ca dễ nhầm: không che', () => {
    const notSensitive = [
        'Thẻ sai Luhn 4111 1111 1111 1112',
        'Thời điểm 1735689600000 ms',
        'Mã đơn 123456789012345 (đầu số 1)',
        'Mã tỉnh sai 999123456789',
        'Số thứ 4 sai 001599012345',
        'Mã cũ 0123456789, số tổng đài 1900 1234',
        'Số tiền 0,912,345,678 đồng',
        'Ảnh logo@2x.png và icon@3x.webp',
        'Nhắn @channel hoặc user@localhost',
        'Phiên bản v1.2.3.4 và 1.2.3, số 256.1.1.1, chuỗi 1.2.3.4.5',
        'Lúc 12:30:45 ngày 01/01/2027',
        'std::vector và Foo::bar::baz, MAC 00:1A:2B:3C:4D:5E',
        'task-management-dashboard-component-long-name',
        'Chuỗi eyJ không phải token',
        'password: xem trong vault (không có dấu =)',
        'https://example.com:8080/path?q=1'
    ];
    for (const input of notSensitive) {
        const out = redact(input);
        assert.equal(out.text, input, `không được che: ${input} -> ${out.text}`);
        assert.deepEqual(out.items, []);
    }
});

test('ca dễ nhầm: loại ưu tiên không bị loại khác cắt ngang', () => {
    // Mật khẩu đứng trước @host không bị nhận nhầm là email.
    const uri = redact('mongodb+srv://u:p%40ss@cluster0.example.net/db');
    assert.equal(uri.text, 'mongodb+srv://u:[PASSWORD_1]@cluster0.example.net/db');
    assert.equal(uri.counts.EMAIL, undefined);

    // 16 số thẻ đứng trước mã CVV: vẫn che đúng phần thẻ.
    const cvv = redact('4111 1111 1111 1111 123');
    assert.equal(cvv.text, '[CARD_1] 123');

    // JWT không bị tách thành API key hay email.
    const jwt = redact('x ' + FAKE.jwt + ' y');
    assert.deepEqual(Object.keys(jwt.counts), ['JWT']);

    // IPv4 trong ::ffff:x.x.x.x vẫn được che.
    assert.match(redact('::ffff:192.0.2.33').text, /\[IP_1\]/);
});

test('cùng giá trị cùng nhãn, khác giá trị khác nhãn, đánh số theo thứ tự', () => {
    const input = [
        'A: Nguyen.Van.A@Example.com, B: tran.b@example.org',
        'Gọi lại A: nguyen.van.a@example.com',
        'SĐT 0900000001 hoặc +84 900 000 001, máy khác 0900 000 002',
        'Thẻ 4111111111111111 = 4111 1111 1111 1111',
        'IP 192.0.2.1, 192.0.2.2, lại 192.0.2.1'
    ].join('\n');
    const out = redact(input);
    assert.equal(out.text, [
        'A: [EMAIL_1], B: [EMAIL_2]',
        'Gọi lại A: [EMAIL_1]',
        'SĐT [PHONE_1] hoặc [PHONE_1], máy khác [PHONE_2]',
        'Thẻ [CARD_1] = [CARD_1]',
        'IP [IP_1], [IP_2], lại [IP_1]'
    ].join('\n'));
    assert.equal(out.counts.EMAIL, 3);
    assert.equal(out.counts.PHONE, 3);
    assert.equal(out.items.length, 7);
    // Bảng nhãn giữ cách viết gặp đầu tiên.
    assert.equal(out.map['[EMAIL_1]'], 'Nguyen.Van.A@Example.com');
    assert.equal(out.map['[PHONE_1]'], '0900000001');
});

test('bật tắt từng loại', () => {
    const input = 'a@example.com 0900000001 192.0.2.7';
    assert.equal(redact(input, { types: ['EMAIL'] }).text, '[EMAIL_1] 0900000001 192.0.2.7');
    assert.equal(redact(input, { types: ['PHONE', 'IP'] }).text, 'a@example.com [PHONE_1] [IP_1]');
    assert.equal(redact(input, { types: [] }).text, input);
    assert.equal(redact(input).text, '[EMAIL_1] [PHONE_1] [IP_1]');
    // Tắt PASSWORD thì phần user:pass@host được coi như email (che thừa, không sót).
    const uri = redact('postgres://app:FakePass123@db.example.com/app', { types: ['EMAIL'] });
    assert.ok(!uri.text.includes('FakePass123'));
});

test('khôi phục từ nhãn', () => {
    const input = 'Liên hệ nguyen.van.a@example.com, IP 192.0.2.10, thẻ 5555555555554444.';
    const out = redact(input);
    assert.equal(restore(out.text, out.map).text, input);

    const answer = 'Đã gửi tới [EMAIL_1] từ [IP_1]. Không biết [EMAIL_9] là ai. Giữ [TODO_1] và [email_1].';
    const back = restore(answer, out.map);
    assert.equal(back.text,
        'Đã gửi tới nguyen.van.a@example.com từ 192.0.2.10. Không biết [EMAIL_9] là ai. Giữ [TODO_1] và [email_1].');
    assert.equal(back.restored, 2);
    assert.deepEqual(back.missing, ['[EMAIL_9]']);
    assert.equal(restore('[EMAIL_1]', {}).restored, 0);
});

test('mọi loại đều có bộ nhận dạng và tên hiển thị', () => {
    const ids = TYPES.map((t) => t.id);
    assert.deepEqual(ids, ['PRIVATE_KEY', 'JWT', 'API_KEY', 'PASSWORD', 'EMAIL', 'CARD', 'CCCD', 'PHONE', 'IP']);
    for (const t of TYPES) assert.ok(t.name.length > 0);
});

test('văn bản dài: đếm đúng, không sót, khôi phục đúng (seed cố định)', () => {
    const rand = mulberry32(20270101);
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const filler = ['Xin chào,', 'log lỗi ở dòng 42:', 'phiên bản 1.2.3', 'lúc 12:30:45', 'std::map',
        'ảnh logo@2x.png', 'mã đơn 123456789012345', 'giá 0,912,345,678 đ', 'OK.', 'kết thúc.'];
    const secrets = [];
    const lines = [];
    for (let i = 0; i < 4000; i++) {
        const kind = Math.floor(rand() * 6);
        const n = String(i).padStart(4, '0');
        let value;
        let type;
        if (kind === 0) { type = 'EMAIL'; value = `user${n}@example.com`; }
        else if (kind === 1) { type = 'PHONE'; value = `0900${n}${String(i % 97).padStart(2, '0')}`; }
        else if (kind === 2) { type = 'IP'; value = `198.51.${Math.floor(i / 250)}.${i % 250 + 1}`; }
        else if (kind === 3) { type = 'CARD'; value = withLuhn('4000' + String(i).padStart(11, '0')); }
        else if (kind === 4) { type = 'CCCD'; value = '001' + '0' + String(90 + (i % 9)) + String(i).padStart(6, '0'); }
        else { type = 'PASSWORD'; value = `Gia${n}Mao`; }
        secrets.push({ type, value });
        const shown = type === 'PASSWORD' ? `Server=db;Password=${value};` : value;
        lines.push(`${pick(filler)} ${shown} ${pick(filler)}`);
    }
    const input = lines.join('\n');
    assert.ok(input.length > 100000);

    const t0 = Date.now();
    const out = redact(input);
    const ms = Date.now() - t0;
    assert.ok(ms < 3000, `chậm quá: ${ms} ms`);

    const expected = {};
    for (const s of secrets) expected[s.type] = (expected[s.type] || 0) + 1;
    assert.deepEqual(out.counts, expected);
    for (const s of secrets) assert.ok(!out.text.includes(s.value), `sót ${s.value}`);
    assert.equal(labels(out).length, secrets.length);
    assert.equal(restore(out.text, out.map).text, input);
});

test('văn bản lắt léo vẫn xử lý nhanh', () => {
    const rand = mulberry32(42);
    const chars = 'a1.:@-_ /=+e9';
    let noisy = '';
    for (let i = 0; i < 200000; i++) noisy += chars[Math.floor(rand() * chars.length)];
    const inputs = ['a'.repeat(200000), '1'.repeat(200000), ':'.repeat(200000), '1.'.repeat(100000),
        'a@'.repeat(100000), '-----BEGIN PRIVATE KEY-----' + 'x'.repeat(200000), noisy];
    for (const input of inputs) {
        const t0 = Date.now();
        const out = redact(input);
        const ms = Date.now() - t0;
        assert.ok(ms < 2000, `chậm quá (${ms} ms) với đầu vào bắt đầu bằng ${input.slice(0, 20)}`);
        assert.equal(restore(out.text, out.map).text, input);
    }
});
