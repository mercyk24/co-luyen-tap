  // [DÙNG CHUNG] Mọi loại cờ (cờ tướng, cờ vua, cờ vây) chạy tệp này. Chỉ dùng RULES và GAME (00-game.js của từng app), không gọi thẳng XQ/CH. Sơ đồ: docs/CAU-TRUC.md
  // 70-settings.js (dùng chung) — Sao lưu / khôi phục dữ liệu người dùng, quyền riêng tư (rút lại đồng ý, xoá dữ liệu).
  // Phần riêng của từng loại cờ nằm trong GAME (00-game.js): tên app, tiền tố lưu trữ, danh sách khoá, kiểm tra dữ liệu.
  // Sao lưu / khôi phục: mọi dữ liệu của app nằm trong localStorage với tiền tố GAME.store ("xq_" cờ tướng, "xc_" cờ vua).
  const Backup = {
    KEY: GAME.store, pending: null,
    collect() {
      const data = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(this.KEY) === 0) data[k.slice(this.KEY.length)] = localStorage.getItem(k);
      }
      return { app: GAME.app, version: APP_VERSION, exportedAt: new Date().toISOString(), data };
    },
    summary(data) {
      const j = k => { try { return JSON.parse(data[k] || 'null'); } catch (e) { return null; } };
      const games = j('games') || [], mine = j('mine') || [], tdone = j('tac_done') || {}, pdone = j('puz_done') || j('done') || {}, ldone = j('les_done') || [];
      // Mục nào app không có (cờ vây không có "Lỗi của bạn", chiến thuật) thì không nhắc; tên bài tập theo GAME.puzName
      const k = o => Object.keys(o).length, has = key => GAME.keys.indexOf(key) >= 0;
      return games.length + ' ván đã lưu' + (has('mine') ? ' · ' + mine.length + ' bài "Lỗi của bạn"' : '') + (has('tac_done') ? ' · ' + k(tdone) + ' bài chiến thuật đã giải' : '') +
        (k(pdone) ? ' · ' + k(pdone) + ' bài ' + (GAME.puzName || 'chiếu hết') : '') + (k(ldone) ? ' · ' + k(ldone) + ' bài học đã xong' : '');
    },
    init() {
      $('#bk-export').onclick = () => this.exportFile();
      $('#bk-import').onclick = () => $('#bk-file').click();
      $('#bk-file').onchange = e => { const f = e.target.files && e.target.files[0]; if (f) this.readFile(f); e.target.value = ''; };
      $('#bk-apply').onclick = () => this.apply();
      $('#bk-cancel').onclick = () => { this.pending = null; this.render(); };
      this.render();
    },
    render() {
      $('#bk-now').textContent = 'Trên máy này: ' + this.summary(this.collect().data) + '. ' + (Keep.at('backup_at') ? 'Sao lưu gần nhất: ' + new Date(Keep.at('backup_at')).toLocaleDateString('vi-VN') + '.' : 'Chưa sao lưu lần nào.');
      $('#bk-confirm').hidden = !this.pending;
      if (this.pending) $('#bk-what').textContent = 'File sao lưu ngày ' + new Date(this.pending.exportedAt).toLocaleString('vi-VN') + ' (phiên bản ' + this.pending.version + '): ' + this.summary(this.pending.data) + '. Khôi phục sẽ thay toàn bộ dữ liệu hiện có trên máy này.';
    },
    exportFile() {
      const obj = this.collect(), txt = JSON.stringify(obj);
      const name = GAME.app.replace(/-luyen-tap$/, '') + '-sao-luu-' + obj.exportedAt.slice(0, 10) + '.json';   // co-tuong / co-vua / co-vay
      const blob = new Blob([txt], { type: 'application/json' });
      const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'application/json' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: name }).then(() => Keep.saved()).catch(() => { /* người dùng huỷ */ });
        return;
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      Keep.saved();
      toast('Đã tạo file ' + name, 'ok');
    },
    // Tệp sao lưu đến từ bên ngoài nên được kiểm tra kỹ trước khi ghi vào máy: chỉ nhận đúng các mục app dùng,
    // mỗi mục phải là JSON hợp lệ, không chứa ký tự dùng được để chèn mã vào trang (< > " ' ` &), và không quá lớn.
    MAX_FILE: 5 * 1024 * 1024,
    KEYS: GAME.keys,
    clean(o) {
      if (!o || typeof o !== 'object' || o.app !== GAME.app || !o.data || typeof o.data !== 'object' || Array.isArray(o.data)) return null;
      const bad = v => typeof v === 'string' && /[<>"'`&\u0000-\u001f]/.test(v);
      const deepOk = (v, depth) => {
        if (depth > 8) return false;
        if (v === null || typeof v === 'number' || typeof v === 'boolean') return typeof v !== 'number' || isFinite(v);
        if (typeof v === 'string') return v.length <= 2000 && !bad(v);
        if (Array.isArray(v)) return v.length <= 5000 && v.every(x => deepOk(x, depth + 1));
        if (typeof v === 'object') return Object.keys(v).length <= 5000 && Object.keys(v).every(k => k.length <= 64 && !bad(k) && deepOk(v[k], depth + 1));
        return false;
      };
      const data = {};
      for (const k of Object.keys(o.data)) {
        if (this.KEYS.indexOf(k) < 0) continue;                      // mục lạ: bỏ qua
        const raw = o.data[k];
        if (typeof raw !== 'string' || raw.length > 2 * 1024 * 1024) return null;
        let v; try { v = JSON.parse(raw); } catch (e) { return null; }
        if (!deepOk(v, 0)) return null;
        if (k === 'games' && !(Array.isArray(v) && v.every(g => g && /^g[A-Za-z0-9_-]{1,40}$/.test(g.id) && isFinite(g.t) && Array.isArray(g.moves)))) return null;
        if (k === 'mine' && !(Array.isArray(v) && v.every(m => m && typeof m.id === 'string' && /^m[A-Za-z0-9_-]{0,40}$/.test(m.id)))) return null;
        if ((k === 'review' || k === 'daily') && !Train.valid(k, v)) return null;
        if (k === 'rate' && !Rate.valid(v)) return null;
        if (GAME.checkKey && !GAME.checkKey(k, v)) return null;
        data[k] = raw;
      }
      const ver = String(o.version || '').slice(0, 20), when = Date.parse(o.exportedAt);
      return { app: o.app, version: /^[0-9.]+$/.test(ver) ? ver : '?', exportedAt: isFinite(when) ? new Date(when).toISOString() : new Date(0).toISOString(), data };
    },
    readFile(f) {
      if (f.size > this.MAX_FILE) { toast('File quá lớn, không phải bản sao lưu của app.', 'warn'); return; }
      const r = new FileReader();
      r.onload = () => {
        let o = null; try { o = this.clean(JSON.parse(r.result)); } catch (e) { o = null; }
        if (!o) { toast('File này không phải bản sao lưu của app, hoặc đã bị sửa nên không an toàn để khôi phục.', 'warn'); return; }
        this.pending = o; this.render();
      };
      r.readAsText(f);
    },
    apply() {
      const o = this.pending; if (!o) return;
      const old = [], keep = [GAME.store + 'consent_net', GAME.store + 'net_sess'];  // sự đồng ý là của máy này, không lấy từ tệp
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(this.KEY) === 0 && keep.indexOf(k) < 0) old.push(k); }
      old.forEach(k => localStorage.removeItem(k));
      Object.keys(o.data).forEach(k => { if (typeof o.data[k] === 'string') localStorage.setItem(this.KEY + k, o.data[k]); });
      Store.set('backup_at', Date.now());   // vừa khôi phục nghĩa là đang có tệp sao lưu
      toast('Đã khôi phục dữ liệu. Đang tải lại…', 'ok');
      setTimeout(() => location.reload(), 600);
    }
  };

  // Nhắc sao lưu trên trang chủ: chỉ khi đã có kha khá tiến độ và 30 ngày qua chưa sao lưu; bấm "Để sau" thì 30 ngày sau mới nhắc lại.
  // Hai mốc backup_at, keep_later là của riêng máy này nên không nằm trong GAME.keys (không vào tệp sao lưu).
  const Keep = {
    MIN: 10, EVERY: 30 * 86400e3,
    at(k) { const t = Store.get(k, 0); return typeof t === 'number' && isFinite(t) && t <= Date.now() ? t : 0; },
    progress() { return ['games', 'puz_done', 'done', 'tac_done', 'les_done'].reduce((n, k) => n + Object.keys(Store.get(k, null) || {}).length, 0); },
    // Safari trên iPhone / iPad khi app chưa nằm trên Màn hình chính: trình duyệt có thể tự xoá dữ liệu của trang lâu không mở
    iosTab() {
      const n = navigator, ios = /iP(hone|ad|od)/.test(n.userAgent) || (/Mac/.test(n.platform) && n.maxTouchPoints > 1);
      return ios && !n.standalone && !matchMedia('(display-mode: standalone)').matches;
    },
    due() { return this.progress() >= this.MIN && Date.now() - Math.max(this.at('backup_at'), this.at('keep_later')) > this.EVERY; },
    saved() { Store.set('backup_at', Date.now()); Backup.render(); this.render(); },
    init() {
      $('#keep-save').onclick = () => Backup.exportFile();
      $('#keep-later').onclick = () => { Store.set('keep_later', Date.now()); this.render(); };
    },
    render() {
      const show = this.due() && !Play.hasGame(), ios = show && this.iosTab();
      $('#keep').hidden = !show; $('#keep-ios').hidden = !ios;
      $('#keep-why').textContent = ios ? 'Safari có thể xoá tiến độ nếu lâu không mở app.' : 'Tiến độ chỉ nằm trên máy này.';
    }
  };

  // Quyền riêng tư: xem / rút lại sự đồng ý chơi qua mạng, xoá toàn bộ dữ liệu của app trên máy.
  const Privacy = {
    init() {
      $('#pv-revoke').onclick = () => {
        if (Play.net() && Net.state !== 'idle') Play.netLeave();
        Consent.revoke(); toast('Đã rút lại sự đồng ý. App sẽ hỏi lại trước khi chơi qua mạng.', 'ok'); this.render();
      };
      $('#pv-wipe').onclick = () => { $('#pv-wipe-confirm').hidden = false; $('#pv-wipe').hidden = true; };
      $('#pv-wipe-no').onclick = () => { $('#pv-wipe-confirm').hidden = true; $('#pv-wipe').hidden = false; };
      $('#pv-wipe-yes').onclick = () => this.wipe();
      this.render();
    },
    render() {
      const c = Consent.get();
      $('#pv-status').textContent = c
        ? 'Bạn đã đồng ý gửi thông tin kết nối để chơi qua mạng lúc ' + new Date(c.t).toLocaleString('vi-VN') + '.'
        : 'Bạn chưa đồng ý chơi qua mạng: app không gửi dữ liệu nào ra khỏi máy.';
      $('#pv-revoke').hidden = !c;
    },
    wipe() {
      try { if (Play.net() && Net.state !== 'idle') Net.leave(); } catch (e) { /* bỏ qua */ }
      const ks = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf(GAME.store) === 0) ks.push(k); }
      ks.forEach(k => localStorage.removeItem(k));
      try { sessionStorage.clear(); } catch (e) { /* bỏ qua */ }
      toast('Đã xoá dữ liệu của app trên máy này. Đang tải lại…', 'ok');
      setTimeout(() => location.reload(), 600);
    }
  };
