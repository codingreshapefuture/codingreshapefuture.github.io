// Giao diện công cụ che dữ liệu. Chỉ đọc và ghi trong trang, không gọi mạng, không lưu lại.
(function () {
    'use strict';

    const R = window.CrfRedact;
    const $ = (id) => document.getElementById(id);

    const typeBox = $('cdl-types');
    const input = $('cdl-input');
    const output = $('cdl-output');
    const summary = $('cdl-summary');
    const tableBody = $('cdl-table-body');
    const mapCount = $('cdl-map-count');
    const answer = $('cdl-answer');
    const restored = $('cdl-restored');
    const restoreStatus = $('cdl-restore-status');

    let current = R.redact('');

    R.TYPES.forEach((t) => {
        const label = document.createElement('label');
        label.className = 'cdl-type';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = t.id;
        box.checked = true;
        const text = document.createElement('span');
        text.textContent = t.name + ' ';
        const code = document.createElement('code');
        code.textContent = '[' + t.id + '_1]';
        text.appendChild(code);
        label.append(box, text);
        typeBox.appendChild(label);
    });

    function enabledTypes() {
        return Array.from(typeBox.querySelectorAll('input:checked')).map((b) => b.value);
    }

    function nameOf(id) {
        const t = R.TYPES.find((x) => x.id === id);
        return t ? t.name : id;
    }

    function renderSummary() {
        const parts = R.TYPES.filter((t) => current.counts[t.id]).map((t) => current.counts[t.id] + ' ' + t.short);
        if (!input.value) {
            summary.textContent = 'Dán văn bản vào ô trên, kết quả hiện ngay ở đây.';
        } else if (parts.length === 0) {
            summary.textContent = 'Không tìm thấy gì để che. Vẫn nên đọc lại trước khi dán.';
        } else {
            summary.textContent = 'Đã che: ' + parts.join(', ') + '. Hãy đọc lại, công cụ có thể sót.';
        }
    }

    function renderTable() {
        tableBody.textContent = '';
        current.items.forEach((item) => {
            const tr = document.createElement('tr');
            [item.label, nameOf(item.type), item.original].forEach((v) => {
                const td = document.createElement('td');
                td.textContent = v;
                tr.appendChild(td);
            });
            tableBody.appendChild(tr);
        });
        mapCount.textContent = String(current.items.length);
    }

    function runRestore() {
        const res = R.restore(answer.value, current.map);
        restored.value = res.text;
        if (!answer.value) {
            restoreStatus.textContent = '';
        } else if (res.missing.length) {
            restoreStatus.textContent = 'Đã trả lại ' + res.restored + ' nhãn. Không có trong bảng: ' + res.missing.join(', ') + '.';
        } else {
            restoreStatus.textContent = 'Đã trả lại ' + res.restored + ' nhãn.';
        }
    }

    function run() {
        current = R.redact(input.value, { types: enabledTypes() });
        output.value = current.text;
        renderSummary();
        renderTable();
        runRestore();
    }

    let timer = null;
    function schedule() {
        clearTimeout(timer);
        timer = setTimeout(run, 120);
    }

    async function copy(area, status) {
        if (!area.value) {
            status.textContent = 'Chưa có gì để chép.';
            return;
        }
        try {
            await navigator.clipboard.writeText(area.value);
        } catch (e) {
            area.select();
            document.execCommand('copy');
        }
        status.textContent = 'Đã chép vào bộ nhớ tạm.';
    }

    input.addEventListener('input', schedule);
    typeBox.addEventListener('change', run);
    answer.addEventListener('input', runRestore);
    $('cdl-copy').addEventListener('click', () => copy(output, $('cdl-copy-status')));
    $('cdl-copy-restored').addEventListener('click', () => copy(restored, restoreStatus));
    $('cdl-clear').addEventListener('click', () => {
        input.value = '';
        answer.value = '';
        $('cdl-copy-status').textContent = '';
        run();
        input.focus();
    });

    run();
})();
