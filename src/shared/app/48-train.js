  // [DÙNG CHUNG] Mọi loại cờ chạy tệp này. Kho bài của từng loại cờ đi qua HOOKS.train (src/<loại cờ>/app/03-hooks.js). Sơ đồ: docs/CAU-TRUC.md
  // 48-train.js — Ôn tập theo lịch và bài hằng ngày (hai nút trên trang chủ của app).
  // Mỗi bài có một mã chung "<tab>:<id>", ví dụ 'puz:12', 'tac:t5', 'tac:m…' (Lỗi của bạn).
  // Lịch ôn (khoá 'review'): { mã: { s: số lần đã đúng, d: ngày đến hạn } }. Làm sai, xem gợi ý hay xem đáp án thì bài vào lịch,
  // hẹn 1 ngày sau; tới hạn mà tự giải đúng ngay thì hẹn tiếp 3 rồi 7 ngày; đúng cả lần sau cùng là thuộc và rời lịch.
  // Bài hằng ngày (khoá 'daily'): { day, done: [mã đã xong hôm nay], days: [các ngày đã xong cả ba bài] }.
  // "Ngày" là số thứ tự ngày theo giờ trên máy, nên bài mới bắt đầu lúc nửa đêm của người chơi.
  const Train = {
    GAPS: [1, 3, 7], MAX: 500, PER_ROUND: 20, LV: ['Dễ', 'Vừa', 'Khó'],
    missed: false, sess: null, known: null,
    today() { const t = new Date(); return Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000); },

    // ---- Dữ liệu trên máy (đọc lại mỗi lần, vì khôi phục sao lưu hoặc một tab khác có thể vừa đổi)
    isDay(n) { return Number.isInteger(n) && n >= 0 && n < 1e6; },
    // Dữ liệu có đúng dạng không (dùng khi đọc và khi khôi phục từ tệp sao lưu)
    valid(k, v) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
      if (k === 'review') return Object.keys(v).every(r => /^[a-z]{2,4}:[A-Za-z0-9_-]{1,48}$/.test(r) && v[r] && this.isDay(v[r].d) && [0, 1, 2].includes(v[r].s));
      const refs = a => Array.isArray(a) && a.every(x => typeof x === 'string');
      return this.isDay(v.day) && refs(v.done) && Array.isArray(v.days) && v.days.every(d => this.isDay(d));
    },
    review() { const v = Store.get('review', {}); return this.valid('review', v) ? v : {}; },
    saveReview(R) {
      const ks = Object.keys(R);
      // Quá nhiều bài: bỏ bớt những bài đã gần thuộc nhất
      if (ks.length > this.MAX) ks.sort((a, b) => R[b].s - R[a].s || R[b].d - R[a].d).slice(0, ks.length - this.MAX).forEach(k => delete R[k]);
      Store.set('review', R);
    },
    daily() {
      const v = Store.get('daily', null), D = this.valid('daily', v) ? v : { day: 0, done: [], days: [] }, t = this.today();
      return D.day === t ? D : { day: t, done: [], days: D.days };
    },

    // ---- Lịch ôn
    exists(ref) { if (!this.known) this.known = new Set(HOOKS.train.refs()); return this.known.has(ref) || HOOKS.train.extra().includes(ref); },
    isDue(ref) { const e = this.review()[ref]; return e ? e.d <= this.today() : HOOKS.train.extra().includes(ref); },
    // Các bài đến hạn, quá hạn lâu nhất trước. "Lỗi của bạn" chưa luyện lần nào thì coi như đến hạn ngay
    due() {
      const R = this.review(), t = this.today(), extra = HOOKS.train.extra();
      return Object.keys(R).filter(r => R[r].d <= t && this.exists(r)).sort((a, b) => R[a].d - R[b].d).concat(extra.filter(r => !R[r]));
    },
    // Lời nhắc dưới bàn cờ sau khi giải xong: điểm trình độ thay đổi ra sao, bao giờ gặp lại bài này
    note(ref) { return [Rate.note(ref), this.when(ref)].filter(Boolean).join(' '); },
    when(ref) {
      const e = this.review()[ref]; if (!e) return '';
      const n = e.d - this.today();
      return n <= 0 ? '' : 'Bài này sẽ quay lại để ôn ' + (n === 1 ? 'vào ngày mai.' : 'sau ' + n + ' ngày.');
    },
    noteHtml(ref) { const t = this.note(ref); return t ? '<br><span class="muted">' + esc(t) + '</span>' : ''; },

    // ---- Các tab luyện tập gọi: begin khi mở bài (mã rỗng: bài không tính điểm trình độ, như khi chơi tính giờ), miss khi sai / xem gợi ý / xem đáp án, solved khi tự giải xong
    begin(ref) { this.missed = false; Rate.begin(ref); },
    miss(ref) {
      this.missed = true; Rate.result(ref, false);
      const R = this.review(); R[ref] = { s: 0, d: this.today() + this.GAPS[0] }; this.saveReview(R);
    },
    // Trả về true nếu bài vừa được coi là đã thuộc
    solved(ref) {
      let learnt = false;
      if (!this.missed) Rate.result(ref, true);
      if (!this.missed && this.isDue(ref)) {
        const R = this.review(), s = (R[ref] ? R[ref].s : 0) + 1;
        if (s >= this.GAPS.length) { delete R[ref]; learnt = true; } else R[ref] = { s, d: this.today() + this.GAPS[s] };
        this.saveReview(R);
      }
      this.markDaily(ref);
      return learnt;
    },

    // ---- Bài hằng ngày: ba bài dễ, vừa, khó. Chọn theo ngày nên ai mở app hôm đó cũng gặp cùng ba bài;
    // bước nhảy nguyên tố cùng nhau với số bài nên đi hết kho rồi mới lặp lại.
    dailyRefs(day) {
      return HOOKS.train.pools().filter(p => p.length).map(p => {
        const gcd = (a, b) => b ? gcd(b, a % b) : a;
        let step = 7919; while (gcd(step, p.length) !== 1) step++;
        return p[(day * step) % p.length];
      });
    },
    markDaily(ref) {
      const D = this.daily(), refs = this.dailyRefs(D.day);
      if (!refs.includes(ref) || D.done.includes(ref)) return;
      D.done.push(ref);
      if (refs.every(r => D.done.includes(r)) && !D.days.includes(D.day)) {
        D.days = D.days.concat(D.day).slice(-400);
        const n = this.streak(D.days);
        toast('Xong bài hằng ngày!' + (n > 1 ? ' Chuỗi ' + n + ' ngày liên tiếp.' : ''), 'ok');
      }
      Store.set('daily', D);
    },
    // Số ngày liên tiếp tính tới hôm nay (hôm nay chưa làm thì tính tới hôm qua, chuỗi chưa mất)
    streak(days) {
      const S = new Set(days); let d = this.today(), n = 0;
      if (!S.has(d)) d--;
      while (S.has(d)) { n++; d--; }
      return n;
    },

    // ---- Lượt làm bài mở từ trang chủ: "Bài kế" đi theo danh sách của lượt, hết thì về trang chủ
    start(refs, name) {
      if (!refs.length) return;
      this.sess = { left: refs.slice(), name, cur: '', seen: [], from: Rate.get().r }; this.step();
    },
    step() {
      const s = this.sess; s.cur = s.left.shift(); s.seen.push(s.cur);
      showTab(s.cur.split(':')[0]); HOOKS.train.open(s.cur);
    },
    // Tab gọi khi bấm "Bài kế". Trả về false nếu bài đang mở không thuộc lượt nào (người dùng đã tự chọn bài khác)
    next(ref) {
      const s = this.sess;
      if (!s || s.cur !== ref) { this.sess = null; return false; }
      // Lượt "Bài hợp sức": chọn từng bài một, theo điểm vừa thay đổi
      if (s.name === 'fit' && s.seen.length < Rate.ROUND) { const r = Rate.pick(s.seen); if (r) s.left.push(r); }
      if (s.left.length) { this.step(); return true; }
      this.sess = null;
      const D = this.daily(), rest = this.dailyRefs(D.day).filter(r => !D.done.includes(r)).length;
      showTab('play'); Play.goHome();
      if (s.name === 'daily' && rest) toast('Còn ' + rest + ' bài hôm nay bạn chưa tự giải.');
      else if (s.name === 'review') toast('Xong lượt ôn tập.', 'ok');
      else if (s.name === 'fit') { const r = Rate.get().r; toast('Xong ' + s.seen.length + ' bài. Điểm trình độ ' + r + ' (' + Rate.sign(r - s.from) + ').', 'ok'); }
      return true;
    },

    // ---- Hai nút trên trang chủ
    init() {
      $('#td-daily').onclick = () => {
        const D = this.daily(), refs = this.dailyRefs(D.day), todo = refs.filter(r => !D.done.includes(r));
        this.start(todo.length ? todo : refs, 'daily');   // xong rồi vẫn mở lại xem được
      };
      $('#td-review').onclick = () => {
        const l = this.due();
        if (l.length) this.start(l.slice(0, this.PER_ROUND), 'review');
        else toast('Chưa có bài nào đến hạn. Bài bạn làm sai sẽ tự quay lại sau 1, 3 và 7 ngày.');
      };
    },
    render() {
      const D = this.daily(), refs = this.dailyRefs(D.day), n = refs.filter(r => D.done.includes(r)).length, st = this.streak(D.days);
      $('#td-daily-s').textContent = (n >= refs.length ? 'Đã xong hôm nay' : 'Xong ' + n + '/' + refs.length + ' bài') + (st ? ' · chuỗi ' + st + ' ngày' : '');
      const due = this.due().length, all = Object.keys(this.review()).filter(r => this.exists(r)).length;
      $('#td-review-s').textContent = due ? due + ' bài đến hạn' : all ? all + ' bài đang chờ' : 'Chưa có bài nào';
      $('#td-daily').classList.toggle('ok', n >= refs.length); $('#td-review').classList.toggle('hot', due > 0);
    }
  };
