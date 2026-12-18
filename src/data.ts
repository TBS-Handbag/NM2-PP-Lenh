// Đọc Google Sheet qua link export CSV công khai (sheet phải share "Anyone with the link → Viewer").
// Logic tính máy/lệnh copy từ tbs-control: lib/data/get-machines.ts, machines.ts, sheet.ts.
//   machines: id | name | short | area | group | sort
//   orders:   id | machine_id | day | seq | start | end   (start/end: "2026-10-28T06:00" giờ VN)
//   workers:  machine_id | role | name

const SHEET_ID = '14fmaUjsQLVRc7rn1Fvpq14vq1GXL-4aNj2_pw5qweFw';
const GID = { machines: '839318669', orders: '1899741470', workers: '1291936315' };

export type Area = 'cut' | 'press';
export type Order = { id: number; code: string; start: string; end: string };
export type WorkerRole = 'operators' | 'counters';
export type Machine = {
    id: string;
    name: string;
    short: string;
    area: Area;
    group: string;
    current: Order | null;
    queue: Order[];
    operators: string[];
    counters: string[];
};
export type Status = 'run' | 'idle' | 'stop';

export const AREAS = {
    cut: { title: 'Trải-Cắt, Bullmer' },
    press: { title: 'Chặt thủy lực' },
} as const;

export const CUT_GROUPS = ['Trải', 'Bullmer'];

export const machinesByArea = (list: Machine[], area: Area) => list.filter((m) => m.area === area);

/** run: đang Hoạt động và còn lệnh chờ · idle: đang Hoạt động lệnh cuối · stop: không có lệnh */
export const statusOf = (m: Machine): Status => (!m.current ? 'stop' : m.queue.length ? 'run' : 'idle');

export function stat(list: Machine[]) {
    const stop = list.filter((m) => statusOf(m) === 'stop').length;
    const queued = list.reduce((n, m) => n + m.queue.length, 0);
    return { total: list.length, active: list.length - stop, queued };
}

/** "2026-10-28T06:00" -> "06:00" */
export const formatTime = (s: string) => s.slice(11, 16);

const VN = 7 * 3_600_000;
/** ms -> "2026-10-28T06:00" giờ VN (VN không có DST nên cộng cứng +7) */
const toVn = (ms: number) => new Date(ms + VN).toISOString().slice(0, 16);
/** "2026-10-28T06:00" giờ VN -> ms */
const fromVn = (s: string) => Date.parse(`${s}+07:00`);
const orderCode = (seq: number) => `L${String(seq).padStart(2, '0')}`;

/** CSV RFC 4180: ô có dấu phẩy/xuống dòng nằm trong "", "" là dấu " thật */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
            else if (ch === '"') quoted = false;
            else cell += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ',') row.push(cell), (cell = '');
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(cell), rows.push(row), (row = []), (cell = '');
        } else cell += ch;
    }
    if (cell || row.length) row.push(cell), rows.push(row);
    return rows;
}

async function readTab(tab: keyof typeof GID) {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${GID[tab]}`;
    // timeout để request treo không kẹt cờ inflight ở App, chặn mọi lần refresh sau
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Không đọc được tab "${tab}" (${res.status})`);
    // sheet bị tắt share công khai thì Google trả trang login HTML với status 200
    if (!res.headers.get('content-type')?.includes('text/csv'))
        throw new Error(`Tab "${tab}" không trả CSV, kiểm tra quyền share của sheet`);
    // bỏ dòng tiêu đề và dòng trống
    return parseCsv(await res.text())
        .slice(1)
        .filter((r) => r[0]);
}

/** Máy kèm lệnh chưa kết thúc (lệnh nối liền nên lệnh đầu là đang chạy, trừ khi nó chưa tới giờ). */
export async function getMachines(): Promise<Machine[]> {
    const [mRows, oRows, wRows] = await Promise.all([readTab('machines'), readTab('orders'), readTab('workers')]);
    const orders = oRows
        .map((r) => ({ id: Number(r[0]), machine: r[1], seq: Number(r[3]), start: fromVn(r[4]), end: fromVn(r[5]) }))
        .sort((a, b) => a.start - b.start);
    const workers = wRows.map((r) => ({ machine: r[0], role: r[1] as WorkerRole, name: r[2] }));
    const now = Date.now();
    const today = fromVn(`${toVn(now).slice(0, 10)}T00:00`);

    return mRows
        .map((r) => ({ id: r[0], name: r[1], short: r[2], area: r[3] as Area, group: r[4], sort: Number(r[5]) }))
        .sort((a, b) => a.sort - b.sort)
        .map(({ id, name, short, area, group }) => {
            const all = orders.filter((o) => o.machine === id && o.end > today);
            // giữ đúng cách tính của bản gốc (slice theo số lệnh đã kết thúc)
            const pending = all.slice(all.filter((o) => o.end <= now).length);
            const list = pending.map((o) => ({ id: o.id, code: orderCode(o.seq), start: toVn(o.start), end: toVn(o.end) }));
            const running = pending.length > 0 && pending[0].start <= now;
            const names = (role: WorkerRole) => workers.filter((w) => w.machine === id && w.role === role).map((w) => w.name);
            return {
                id,
                name,
                short,
                area,
                group,
                current: running ? list[0] : null,
                queue: running ? list.slice(1) : list,
                operators: names('operators'),
                counters: names('counters'),
            };
        });
}

// ---- Bullmer: file máy dán vào tab trùng id máy (bullmer-1, bullmer-2); app không đọc tab đó mà đọc TINH TOAN ----
export const BULLMER_IDS = ['bullmer-1', 'bullmer-2'];
// tab TINH TOAN: 2 khối cạnh nhau, khối trái = BULLMER_IDS[0], khối phải = BULLMER_IDS[1]
// mỗi khối: Ngày (01/12/2026) | Làm việc | Cắt | % hiệu suất; dòng 1: ô % tháng này nằm ở cột Cắt của khối (D1, I1)
// app chỉ đọc số % sheet đã tính, không tự chia
export const BULLMER_DAY_TAB = 'TINH TOAN';
const DAY_BLOCKS = [1, 6]; // cột ngày của từng khối (B, G); % ngày ở c+3, % tháng ở dòng 1 c+2
// ô L2 của TINH TOAN: gõ gì vào (vd x) = đang tính lại số, TV hiện "Đang cập nhật" thay vì số; xoá ô = hiện lại
const UPDATING_COL = 11;
// tab bullmer-thang: tổng các tháng đã qua, mỗi máy mỗi tháng 1 dòng, chép từ tổng tháng ở tab TINH TOAN
// cột: A Máy (bullmer-1) | B Tháng (2026-11, định dạng văn bản thuần) | C Hiệu suất (%, vd 74,0)
export const BULLMER_MONTH_TAB = 'bullmer-thang';

export type BullmerDay = { eff: number | null };
export type BullmerMonth = { month: string; eff: number | null };
/** days: ngày "2026-11-30" -> số trong ngày, tăng dần; months: [tháng này từ file máy, tháng trước từ bullmer-thang] */
export type Bullmer = { id: string; months: BullmerMonth[]; days: Map<string, BullmerDay> };

/** "1,234.5" | "53,2" | "53.2" -> số */
const num = (s = '') => Number(s.includes('.') ? s.replace(/,/g, '') : s.replace(',', '.'));
/** ô số của sheet locale VN: "15.226" | "11.477,2" (chấm = phân cách nghìn) -> số; còn lại như num.
 *  shortcut: "1.226" cũng hiểu là 1226, được vì tổng phút cả tháng luôn hàng nghìn và máy chỉ ghi 1 số lẻ */
const vnNum = (s = '') => (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s.trim()) ? Number(s.trim().replace(/\./g, '').replace(',', '.')) : num(s.trim()));

/** ô % của sheet ("76,65") -> 0.7665; ô trống/rác -> null. App không tự tính, chỉ đọc số sheet đã tính */
const pct = (s = '') => {
    s = s.replace('%', ''); // ô format Phần trăm hiện "76,65%"
    const v = vnNum(s);
    return s.trim() && Number.isFinite(v) ? v / 100 : null;
};

/** tab theo tên qua gviz (khỏi cần gid). Tab chưa tạo hoặc còn trống thì gviz trả tab đầu -> không dòng nào hợp lệ -> rỗng */
async function readNamedTab(name: string) {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(name)}`;
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Không đọc được tab "${name}" (${res.status})`);
    return parseCsv(await res.text());
}

/** days: [ngày yyyy-mm-dd, %] của máy id; monthPct: % tháng này (dòng 1 của sheet) */
export function bullmerStat(id: string, days: [string, number][], monthPct: number | null, history: string[][]): Bullmer | null {
    if (!days.length) return null;
    const sorted = [...days].sort((a, b) => a[0].localeCompare(b[0]));
    const [y, m] = sorted[sorted.length - 1][0].split('-').map(Number);
    const cur = `${y}-${String(m).padStart(2, '0')}`;
    // tháng trước: dòng bullmer-thang, trùng tháng thì lấy dòng dưới cùng (nhập lại = thêm dòng mới);
    // chưa nhập hoặc ô % trống thì eff null -> hiện "–"
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    const h = [...history].reverse().find((r) => r[0]?.trim() === id && r[1]?.trim() === prev && r[2]?.trim());
    return {
        id,
        months: [
            { month: cur, eff: monthPct },
            { month: prev, eff: h ? pct(h[2]) : null },
        ],
        days: new Map(sorted.map(([d, eff]) => [d, { eff }])),
    };
}

/** Lỗi đọc tab Bullmer không được làm sập bảng TV: App bắt lỗi và để null */
export async function getBullmer(): Promise<Bullmer[] | 'updating'> {
    const [history, rows] = await Promise.all([
        // tab tháng cũ chỉ là phụ: đọc lỗi thì tháng trước hiện "–", không kéo sập số tháng này
        readNamedTab(BULLMER_MONTH_TAB).catch(() => []),
        readNamedTab(BULLMER_DAY_TAB),
    ]);
    if (rows[1]?.[UPDATING_COL]?.trim()) return 'updating';
    return BULLMER_IDS.map((id, i) => {
        const c = DAY_BLOCKS[i];
        const days = rows.flatMap((r): [string, number][] => {
            const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(r[c]?.trim() ?? '');
            const e = pct(r[c + 3]);
            return d && e !== null ? [[`${d[3]}-${d[2]}-${d[1]}`, e]] : [];
        });
        return bullmerStat(id, days, pct(rows[0]?.[c + 2]), history);
    }).filter((b) => b !== null);
}
