  // [DÙNG CHUNG] Mọi loại cờ chạy tệp này. Độ khó từng bài đi qua HOOKS.train.levels / done (src/<loại cờ>/app/03-hooks.js). Sơ đồ: docs/CAU-TRUC.md
  // 49-rate.js — Điểm trình độ, chọn bài hợp sức, trang Tiến bộ (biểu đồ điểm theo ngày).
  // Khoá 'rate': { r: điểm, n: số bài đã tính, days: [[ngày, điểm cuối ngày, số bài, số bài tự giải đúng], …] }. "Ngày" như ở 48-train.js.
  // Cách tính kiểu Elo: mỗi bài coi như một đối thủ có điểm bằng độ khó. Chỉ tính lần đầu gặp một bài (chưa giải, chưa nằm trong
  // lịch ôn), nên làm lại bài cũ không cày được điểm. Tự giải đúng ngay là thắng; đi sai, xem gợi ý hay đáp án là thua.
  // Bài làm trong chế độ tính giờ và "Lỗi của bạn" không tính điểm. Điểm chỉ để so với chính mình, không phải hệ số Elo thi đấu.
  const Rate = {
    START: 900, MIN: 100, MAXR: 3000, NEW: 10, ROUND: 10, KEEP: 730,
    ref: '', last: null, lv: null, range: 30, RANGES: [[30, '30 ngày'], [90, '90 ngày'], [0, 'Tất cả']],

    valid(v) {
      const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
      return !!v && typeof v === 'object' && int(v.r, this.MIN, this.MAXR) && int(v.n, 0, 1e6) && Array.isArray(v.days) && v.days.length <= this.KEEP &&
        v.days.every((d, i) => Array.isArray(d) && d.length === 4 && Train.isDay(d[0]) && (!i || d[0] > v.days[i - 1][0]) && int(d[1], this.MIN, this.MAXR) && int(d[2], 1, 1e5) && int(d[3], 0, d[2]));
    },
    get() { const v = Store.get('rate', null); return this.valid(v) ? v : { r: this.START, n: 0, days: [] }; },
    levels() { if (!this.lv) this.lv = new Map(HOOKS.train.levels()); return this.lv; },
    fresh(ref, R) { return !HOOKS.train.done(ref) && !(R || Train.review())[ref]; },

    // ---- Train gọi: mở bài, rồi kết quả đầu tiên của bài đó
    begin(ref) { this.last = null; this.ref = ref && this.levels().has(ref) && this.fresh(ref) ? ref : ''; },
    result(ref, ok) {
      if (!this.ref || this.ref !== ref) return;
      this.ref = '';
      const v = this.get(), t = Train.today(), was = v.r;
      const k = v.n < this.NEW ? 80 : v.n < 30 ? 40 : 20;   // mấy bài đầu đổi nhanh để tìm đúng mức, sau đó ổn định dần
      const expect = 1 / (1 + Math.pow(10, (this.levels().get(ref) - v.r) / 400));
      const step = Math.max(1, Math.round(k * Math.abs((ok ? 1 : 0) - expect)));
      v.r = Math.min(this.MAXR, Math.max(this.MIN, v.r + (ok ? step : -step))); v.n++;
      let d = v.days[v.days.length - 1];
      if (!d || d[0] < t) { d = [t, v.r, 0, 0]; v.days.push(d); }   // đồng hồ máy bị chỉnh lùi: ghi vào ngày cuối đang có
      d[1] = v.r; d[2]++; if (ok) d[3]++;
      v.days = v.days.slice(-this.KEEP);
      Store.set('rate', v);
      this.last = { ref, r: v.r, d: v.r - was };
    },
    sign(n) { return n > 0 ? '+' + n : n < 0 ? '−' + -n : '±0'; },
    note(ref) { const l = this.last; return l && l.ref === ref ? 'Điểm trình độ ' + l.r + ' (' + this.sign(l.d) + ').' : ''; },

    // ---- Bài hợp sức: bài mới có độ khó hơi thấp hơn điểm hiện tại (đúng khoảng hai phần ba số bài là vừa sức).
    // Lấy ngẫu nhiên trong nhóm gần mức đó nhất; hết bài mới thì cho gặp lại bài cũ (không tính điểm).
    pick(skip) {
      const target = this.get().r - 110, R = Train.review(), all = Array.from(this.levels()).filter(x => !skip.includes(x[0]));
      const news = all.filter(x => this.fresh(x[0], R)), from = news.length ? news : all;
      if (!from.length) return '';
      const far = from.map(x => Math.abs(x[1] - target)).sort((a, b) => a - b), lim = Math.max(50, far[Math.min(14, far.length - 1)]);
      const near = from.filter(x => Math.abs(x[1] - target) <= lim);
      return near[Math.floor(Math.random() * near.length)][0];
    },

    // ---- Trang chủ và trang Tiến bộ
    // Thay đổi so với trước đó span ngày (chưa đủ lâu thì so với ngày đầu tiên có điểm); null khi chưa có gì để so
    change(v, span) {
      const from = Train.today() - span, D = v.days;
      if (v.n < this.NEW || D.length < 2) return null;
      const before = span ? D.filter(d => d[0] <= from).pop() : null;
      return v.r - (before || D[0])[1];
    },
    init() {
      $('#td-fit').onclick = () => { const r = this.pick([]); if (r) Train.start([r], 'fit'); };
      $('#td-prog').onclick = () => showTab('prog');
      $('#prog-back').onclick = () => { showTab('play'); Play.goHome(); };
      $('#prog-fit').onclick = () => $('#td-fit').click();
      $('#prog-range').innerHTML = this.RANGES.map(r => '<button class="chip" data-v="' + r[0] + '">' + r[1] + '</button>').join('');
      $$('#prog-range .chip').forEach(b => b.onclick = () => { this.range = +b.dataset.v; this.render(); });
      window.addEventListener('resize', () => { if (!$('#v-prog').hidden) this.render(); });
    },
    renderHome() {
      const v = this.get(), c = this.change(v, 30);
      $('#td-fit-s').textContent = v.n ? 'Điểm ' + v.r : 'Theo trình độ';
      $('#td-prog-s').textContent = c === null ? (v.n ? v.n + ' bài đã tính' : 'Xem biểu đồ') : this.sign(c) + ' trong 30 ngày';
    },
    render() {
      const v = this.get(), span = this.range, from = span ? Train.today() - span : -1;
      const D = v.days.filter(d => d[0] > from), n = D.reduce((s, d) => s + d[2], 0), ok = D.reduce((s, d) => s + d[3], 0), c = this.change(v, span);
      $$('#prog-range .chip').forEach(b => { b.classList.toggle('on', +b.dataset.v === span); b.setAttribute('aria-pressed', String(+b.dataset.v === span)); });
      $('#prog-score').textContent = v.n ? String(v.r) : '—';
      $('#prog-sub').textContent = !v.n ? 'Chưa có điểm' : v.n < this.NEW ? 'Tạm tính, còn ' + (this.NEW - v.n) + ' bài nữa' : c === null ? 'Điểm trình độ' : this.sign(c) + (span ? ' trong ' + span + ' ngày' : ' từ ngày đầu');
      $('#prog-n').textContent = n; $('#prog-ok').textContent = n ? Math.round(ok / n * 100) + '%' : '—';
      $('#prog-streak').textContent = Train.streak(Train.daily().days);
      this.drawChart(v, D, from);
      const T = D.slice(-60).reverse();
      $('#prog-table').hidden = !T.length;
      $('#prog-rows').innerHTML = T.map(d => '<tr><td>' + this.date(d[0], true) + '</td><td>' + d[1] + '</td><td>' + d[3] + '/' + d[2] + '</td></tr>').join('');
    },
    date(d, year) { const t = new Date(d * 86400000), p = x => ('0' + x).slice(-2); return p(t.getUTCDate()) + '/' + p(t.getUTCMonth() + 1) + (year ? '/' + t.getUTCFullYear() : ''); },
    // Một đường duy nhất: điểm cuối mỗi ngày có làm bài, trục ngang theo ngày thật. Chạm hoặc rê để xem từng ngày.
    drawChart(v, D, from) {
      const box = $('#prog-chart'), tip = $('#prog-tip');
      const before = v.days.filter(d => d[0] <= from).pop();   // điểm mang sang từ trước khoảng đang xem
      const P = (before && D.length ? [[from, before[1], 0, 0]] : []).concat(D);
      tip.textContent = P.length < 2 ? (v.n ? 'Làm bài thêm một ngày nữa sẽ có đường biểu diễn.' : 'Làm vài bài hợp sức để có điểm đầu tiên.') : 'Chạm vào biểu đồ để xem từng ngày.';
      box.hidden = P.length < 2; box.innerHTML = '';
      if (P.length < 2) return;
      const W = Math.max(240, box.clientWidth), H = 180, L = 38, R = 14, T = 20, B = 24;
      const ys = P.map(p => p[1]), a = Math.min(...ys), b = Math.max(...ys), gap = [20, 50, 100, 200, 500, 1000].find(s => (b - a) / s <= 3) || 1000;
      let lo = Math.floor(a / gap) * gap, hi = Math.ceil(b / gap) * gap; if (lo === hi) { lo -= gap; hi += gap; }
      const x0 = P[0][0], x1 = P[P.length - 1][0], X = d => L + (d - x0) / (x1 - x0) * (W - L - R), Y = r => T + (hi - r) / (hi - lo) * (H - T - B), f = n => n.toFixed(1);
      let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="Điểm trình độ từ ' + this.date(x0) + ' đến ' + this.date(x1) + ': từ ' + P[0][1] + ' tới ' + v.r + '">';
      for (let r = lo; r <= hi; r += gap) s += '<line class="p-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + f(Y(r)) + '" y2="' + f(Y(r)) + '"/><text x="' + (L - 6) + '" y="' + f(Y(r) + 4) + '" text-anchor="end">' + r + '</text>';
      s += '<text x="' + L + '" y="' + (H - 6) + '">' + this.date(x0) + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + this.date(x1) + '</text>';
      s += '<polyline class="p-line" points="' + P.map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ') + '"/>';
      const e = P[P.length - 1];
      s += '<line class="p-cur" y1="' + T + '" y2="' + (H - B) + '" hidden/><circle class="p-dot" cx="' + f(X(e[0])) + '" cy="' + f(Y(e[1])) + '" r="4.5"/></svg>';
      box.innerHTML = s;
      const svg = box.firstChild, cur = svg.querySelector('.p-cur'), dot = svg.querySelector('.p-dot');
      const show = ev => {
        const q = svg.getBoundingClientRect(), x = (ev.clientX - q.left) * W / q.width;
        const p = P.reduce((m, y) => Math.abs(X(y[0]) - x) < Math.abs(X(m[0]) - x) ? y : m);
        cur.removeAttribute('hidden'); cur.setAttribute('x1', f(X(p[0]))); cur.setAttribute('x2', f(X(p[0])));
        dot.setAttribute('cx', f(X(p[0]))); dot.setAttribute('cy', f(Y(p[1])));
        tip.textContent = this.date(p[0], true) + ': ' + p[1] + ' điểm' + (p[2] ? ', tự giải đúng ' + p[3] + '/' + p[2] + ' bài' : '');
      };
      svg.addEventListener('pointerdown', show); svg.addEventListener('pointermove', show);
    }
  };
