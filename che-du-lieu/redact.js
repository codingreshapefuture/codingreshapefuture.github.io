/*
 * Che dữ liệu nhạy cảm trước khi dán vào AI.
 * Chạy hoàn toàn trong trình duyệt (hoặc Node khi chạy test), không gọi mạng, không thư viện ngoài.
 * Cùng một giá trị luôn nhận cùng một nhãn, ví dụ [EMAIL_1].
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.CrfRedact = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // Thứ tự = độ ưu tiên khi hai loại chồng lên nhau (loại đứng trước thắng).
    const TYPES = [
        { id: 'PRIVATE_KEY', name: 'Private key', short: 'private key' },
        { id: 'JWT', name: 'JWT', short: 'JWT' },
        { id: 'API_KEY', name: 'API key phổ biến', short: 'API key' },
        { id: 'PASSWORD', name: 'Mật khẩu trong chuỗi kết nối', short: 'mật khẩu' },
        { id: 'EMAIL', name: 'Email', short: 'email' },
        { id: 'CARD', name: 'Số thẻ ngân hàng (kiểm Luhn)', short: 'số thẻ' },
        { id: 'CCCD', name: 'Số CCCD', short: 'CCCD' },
        { id: 'PHONE', name: 'Số điện thoại Việt Nam', short: 'số điện thoại' },
        { id: 'IP', name: 'Địa chỉ IP', short: 'IP' }
    ];

    // Mã tỉnh, thành trong 3 số đầu của CCCD 12 số (theo 63 tỉnh, thành trước sáp nhập 2025).
    const CCCD_PROVINCES = new Set((
        '001 002 004 006 008 010 011 012 014 015 017 019 020 022 024 025 026 027 030 031 033 034 035 036 ' +
        '037 038 040 042 044 045 046 048 049 051 052 054 056 058 060 062 064 066 067 068 070 072 074 075 ' +
        '077 079 080 082 083 084 086 087 089 091 092 093 094 095 096'
    ).split(' '));

    const FILE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'avif', 'bmp', 'ico']);

    function luhnValid(digits) {
        if (!/^\d+$/.test(digits)) return false;
        let sum = 0;
        let double = false;
        for (let i = digits.length - 1; i >= 0; i--) {
            let d = digits.charCodeAt(i) - 48;
            if (double) {
                d *= 2;
                if (d > 9) d -= 9;
            }
            sum += d;
            double = !double;
        }
        return sum % 10 === 0;
    }

    // Duyệt mọi kết quả của regex (cờ g, thêm d nếu cần vị trí nhóm).
    function eachMatch(re, text, fn) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text)) !== null) {
            if (m[0].length === 0) {
                re.lastIndex++;
                continue;
            }
            fn(m);
        }
    }

    // Lấy vị trí nhóm đầu tiên có giá trị trong các nhóm đã cho (cần cờ d).
    function groupSpan(m, groups) {
        for (const g of groups) {
            if (m[g] !== undefined && m[g] !== '') {
                return { start: m.indices[g][0], end: m.indices[g][1], value: m[g] };
            }
        }
        return null;
    }

    const detectors = {
        PRIVATE_KEY(text, add) {
            // Thiếu dòng END thì che tới hết văn bản: thà che thừa còn hơn sót.
            const re = /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?)-----[\s\S]*?(?:-----END \1-----|$)/g;
            eachMatch(re, text, (m) => add(m.index, m.index + m[0].length, m[0]));
        },

        JWT(text, add) {
            const re = /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{5,}\.ey[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;
            eachMatch(re, text, (m) => add(m.index, m.index + m[0].length, m[0]));
        },

        API_KEY(text, add) {
            const patterns = [
                /(?<![A-Za-z0-9])(?:AKIA|ASIA)[0-9A-Z]{16}(?![A-Za-z0-9])/g, // AWS access key id
                /(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9]{36,255}(?![A-Za-z0-9_])/g, // GitHub
                /(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{22,255}/g, // GitHub fine-grained
                /(?<![A-Za-z0-9_-])glpat-[A-Za-z0-9_-]{20,}/g, // GitLab
                /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{20,}/g, // OpenAI, Anthropic (sk-ant-...), DeepSeek...
                /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{35}(?![A-Za-z0-9_-])/g, // Google API key
                /(?<![A-Za-z0-9_-])xox[abposr]-[A-Za-z0-9-]{10,}/g, // Slack
                /(?<![A-Za-z0-9_])(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}/g, // Stripe
                /(?<![A-Za-z0-9_])npm_[A-Za-z0-9]{36}(?![A-Za-z0-9_])/g, // npm
                /(?<![A-Za-z0-9_])hf_[A-Za-z0-9]{30,}(?![A-Za-z0-9_])/g, // Hugging Face
                /(?<![\d:])\d{8,10}:AA[A-Za-z0-9_-]{33}(?![A-Za-z0-9_-])/g // Telegram bot token
            ];
            for (const re of patterns) {
                eachMatch(re, text, (m) => add(m.index, m.index + m[0].length, m[0]));
            }
            // AWS secret access key chỉ nhận ra được nhờ tên biến đứng trước.
            const aws = /(?<![A-Za-z])aws_secret_access_key["']?\s*[=:]\s*["']?([A-Za-z0-9/+=]{40})(?![A-Za-z0-9/+=])/gid;
            eachMatch(aws, text, (m) => {
                const s = groupSpan(m, [1]);
                if (s) add(s.start, s.end, s.value);
            });
        },

        PASSWORD(text, add) {
            // scheme://user:mật-khẩu@host (postgres, mysql, mongodb, redis, amqp, ftp, https...)
            const uri = /(?<![A-Za-z0-9+.-])[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s:\/@]*:([^\s@\/]+)@/gd;
            eachMatch(uri, text, (m) => {
                const s = groupSpan(m, [1]);
                if (s) add(s.start, s.end, s.value);
            });
            // Password=...; Pwd=...; ?password=...& ; DB_PASSWORD=...
            const kv = /(?<![A-Za-z])(?:password|passwd|pwd)\s*=\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^;\s"'&]+))/gid;
            eachMatch(kv, text, (m) => {
                const s = groupSpan(m, [1, 2, 3]);
                if (s) add(s.start, s.end, s.value);
            });
        },

        EMAIL(text, add) {
            const re = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+([A-Za-z]{2,}))(?![A-Za-z0-9-])/g;
            eachMatch(re, text, (m) => {
                const local = m[0].slice(0, m[0].indexOf('@'));
                if (local.startsWith('.') || local.endsWith('.')) return;
                if (m[1].split('.').some((label) => label.startsWith('-') || label.endsWith('-'))) return;
                if (FILE_EXTENSIONS.has(m[2].toLowerCase())) return; // logo@2x.png
                add(m.index, m.index + m[0].length, m[0]);
            });
        },

        CARD(text, add) {
            const patterns = [
                /(?<![\w-])\d{4}([ -])\d{4}\1\d{4}\1\d{4}\1\d{3}(?![\w])/g, // 19 số chia nhóm
                /(?<![\w-])\d{4}([ -])\d{4}\1\d{4}\1\d{4}(?![\w])/g, // 16 số chia nhóm
                /(?<![\w-])\d{4}([ -])\d{6}\1\d{5}(?![\w])/g, // Amex 4-6-5
                /(?<![\w-])\d{13,19}(?![\w])/g // liền nhau
            ];
            for (const re of patterns) {
                eachMatch(re, text, (m) => {
                    const digits = m[0].replace(/\D/g, '');
                    // Đầu số của Visa, Mastercard, Amex, JCB, Discover, UnionPay, Napas (9704).
                    if (!/^(?:[2-6]|9704)/.test(digits)) return;
                    if (!luhnValid(digits)) return;
                    add(m.index, m.index + m[0].length, m[0], digits);
                });
            }
        },

        CCCD(text, add) {
            const re = /(?<![\w])\d{12}(?![\w])/g;
            eachMatch(re, text, (m) => {
                const v = m[0];
                if (!CCCD_PROVINCES.has(v.slice(0, 3))) return;
                if (v[3] > '3') return; // số thứ 4: giới tính + thế kỷ sinh (0-3 cho 1900-2099)
                add(m.index, m.index + v.length, v);
            });
        },

        PHONE(text, add) {
            const re = /(?<![\w+])(?:\(\+84\)|\+84|0084|84|0)(?:[ .-]?\d){9,10}(?![\w])/g;
            eachMatch(re, text, (m) => {
                let digits = m[0].replace(/\D/g, '');
                if (digits.startsWith('0084')) digits = '0' + digits.slice(4);
                else if (digits.startsWith('84')) digits = '0' + digits.slice(2);
                const mobile = /^0(?:3[2-9]|5[25689]|7[06-9]|8[1-9]|9\d)\d{7}$/;
                const landline = /^02\d{9}$/;
                if (!mobile.test(digits) && !landline.test(digits)) return;
                add(m.index, m.index + m[0].length, m[0], digits);
            });
        },

        IP(text, add) {
            const octet = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
            const v4 = new RegExp('(?<![\\w.])' + octet + '(?:\\.' + octet + '){3}(?![\\w]|\\.\\d)', 'g');
            eachMatch(v4, text, (m) => add(m.index, m.index + m[0].length, m[0]));

            const v6 = /(?<![\w:.])(?:[0-9A-Fa-f]{0,4}:){2,7}[0-9A-Fa-f]{0,4}(?![\w:]|\.\d)/g;
            eachMatch(v6, text, (m) => {
                const v = m[0];
                if (v === '::' || /:::/.test(v)) return;
                const compressed = v.split('::').length - 1;
                if (compressed > 1) return;
                if (/^:[^:]/.test(v) || /[^:]:$/.test(v)) return;
                const groups = v.split(':');
                if (compressed === 0 && (groups.length !== 8 || groups.includes(''))) return;
                if (!/\d/.test(v)) return; // loại Abc::def trong mã nguồn
                add(m.index, m.index + v.length, v, v.toLowerCase());
            });
        }
    };

    function normalizeValue(type, value) {
        if (type === 'EMAIL') return value.toLowerCase();
        return value;
    }

    /**
     * Che dữ liệu nhạy cảm.
     * @param {string} text
     * @param {{types?: string[]}} [options] loại cần che; mặc định tất cả
     * @returns {{text: string, map: Object<string,string>, counts: Object<string,number>, items: Array}}
     */
    function redact(text, options) {
        text = String(text == null ? '' : text);
        const enabled = new Set((options && options.types) || TYPES.map((t) => t.id));
        const found = [];
        TYPES.forEach((t, priority) => {
            if (!enabled.has(t.id)) return;
            detectors[t.id](text, (start, end, original, key) => {
                if (end <= start) return;
                found.push({ type: t.id, priority, start, end, original, key: key || normalizeValue(t.id, original) });
            });
        });

        // Loại ưu tiên cao giữ chỗ trước; cùng loại thì chuỗi dài hơn thắng.
        found.sort((a, b) => a.priority - b.priority || (b.end - b.start) - (a.end - a.start) || a.start - b.start);
        const taken = new Uint8Array(text.length);
        const accepted = [];
        for (const f of found) {
            let free = true;
            for (let i = f.start; i < f.end; i++) {
                if (taken[i]) {
                    free = false;
                    break;
                }
            }
            if (!free) continue;
            taken.fill(1, f.start, f.end);
            accepted.push(f);
        }
        accepted.sort((a, b) => a.start - b.start);

        // Đánh số theo thứ tự xuất hiện; cùng giá trị thì cùng nhãn.
        const labelOf = new Map();
        const next = {};
        const counts = {};
        const map = {};
        const items = [];
        let out = '';
        let pos = 0;
        for (const f of accepted) {
            const k = f.type + '\u0000' + f.key;
            let label = labelOf.get(k);
            if (!label) {
                next[f.type] = (next[f.type] || 0) + 1;
                label = '[' + f.type + '_' + next[f.type] + ']';
                labelOf.set(k, label);
                map[label] = f.original;
                items.push({ label, type: f.type, original: f.original });
            }
            counts[f.type] = (counts[f.type] || 0) + 1;
            out += text.slice(pos, f.start) + label;
            pos = f.end;
        }
        out += text.slice(pos);
        return { text: out, map, counts, items };
    }

    /**
     * Thay nhãn trong câu trả lời của AI bằng giá trị gốc.
     * @returns {{text: string, restored: number, missing: string[]}}
     */
    function restore(text, map) {
        text = String(text == null ? '' : text);
        const ids = TYPES.map((t) => t.id).join('|');
        const re = new RegExp('\\[(?:' + ids + ')_\\d+\\]', 'g');
        let restored = 0;
        const missing = new Set();
        const out = text.replace(re, (label) => {
            if (map && Object.prototype.hasOwnProperty.call(map, label)) {
                restored++;
                return map[label];
            }
            missing.add(label);
            return label;
        });
        return { text: out, restored, missing: Array.from(missing) };
    }

    return { TYPES, redact, restore, luhnValid };
});
