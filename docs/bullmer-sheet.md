# Bullmer trên Google Sheet

App chỉ đọc 2 tab: `TINH TOAN` (số theo ngày) và `bullmer-thang` (tổng các tháng cũ).

`TINH TOAN`: 2 khối cạnh nhau, trái = bullmer-1 (cột B:E), phải = bullmer-2 (cột G:J). Mỗi khối: Ngày `dd/mm/yyyy` |
Làm việc (phút) | Cắt (phút) | % hiệu suất. App **chỉ đọc số %** sheet đã tính, không tự chia.
% ngày ở cột E (máy 1) và J (máy 2). % cả tháng ở dòng 1, ô D1 (máy 1) và I1 (máy 2). Đổi vị trí cột thì sửa `DAY_BLOCKS` trong `src/data.ts`.
Các mục dưới đây về `bullmer-ca` / `bullmer-tinh` là cách tính cũ, có thể không còn khớp với `TINH TOAN`.

| Tab | Ai sửa | Nội dung |
|---|---|---|
| `bullmer-1`, `bullmer-2` | Dán đè hằng ngày | File máy xuất từ ngày 1 tới nay, dán vào ô A1 |
| `bullmer-ca` | Sửa khi đổi giờ ca | Các ca máy chạy |
| `bullmer-tinh` | Không sửa, toàn công thức | Số theo ngày + bảng tổng tháng |
| `bullmer-thang` | Đầu tháng chép 1 lần | Tổng tháng cũ |

Cách tính: file nào vắt ra ngoài ca (nghỉ trưa, nghỉ chiều, sau 21:00) thì phần ngoài ca bị coi là máy dừng,
trừ khỏi thời gian làm việc, phút cắt giữ nguyên. File chạy trọn ngoài ca bị bỏ.

## Hằng ngày: dán file máy

1. Mở file máy xuất (từ ngày 1 tới hôm nay), `Ctrl+A` → `Ctrl+C`.
2. Vào tab `bullmer-1`, `Ctrl+A` → `Delete` để xoá sạch dữ liệu cũ
   (đầu tháng file mới ngắn hơn file cũ, không xoá thì dòng tháng trước còn sót bên dưới).
3. Bấm ô **A1** → `Ctrl+V`.
4. Làm y vậy với file máy 2 vào tab `bullmer-2`.

`bullmer-tinh` tự tính lại, TV tự cập nhật. Không chèn/xoá **cột** trong tab máy: công thức đọc cố định cột G:J.

## Tạm ẩn số trên TV

Đang sửa hoặc tính lại data: tab `TINH TOAN`, ô **L2** gõ `x` → TV hiện "Đang cập nhật số liệu…" thay vì số.
Xoá `x` → TV hiện lại số ở lần tải kế tiếp.

## Đầu tháng: trước khi dán file tháng mới

1. Tab `bullmer-tinh`, bảng G:J: copy các dòng của tháng vừa xong (cả 2 máy).
2. Tab `bullmer-thang`, dán xuống dưới cùng bằng **chuột phải → Dán đặc biệt → Chỉ giá trị**.
3. Rồi mới làm các bước hằng ngày ở trên.

Quên bước này thì dán đè xong là mất số tháng cũ, TV hiện "–" cho tháng trước.

## Tab `bullmer-ca`

A1:B4 là 3 ca (cố định 3 ca, không thêm):

| | A | B |
|---|---|---|
| 1 | Bắt đầu | Kết thúc |
| 2 | 7:30 | 11:30 |
| 3 | 12:30 | 16:30 |
| 4 | 17:00 | 21:00 |

D:O là bảng tính từng file máy, mỗi cột 1 bước, bấm ô nào cũng thấy file đó bị trừ bao nhiêu.
Dòng 1 là tiêu đề gõ tay, dòng 2 là công thức tự tràn xuống:

| Cột | Tiêu đề | Ô dòng 2 |
|---|---|---|
| D:H | Máy, Bắt đầu, Kết thúc, Làm việc (máy), Cắt (máy) | gom file 2 máy (công thức dưới) |
| I | Ngày | `=ARRAYFORMULA(IF(E2:E=""; ""; TEXT(INT(E2:E); "yyyy-mm-dd")))` |
| J | Phút ca 1 | `=ARRAYFORMULA(IF(E2:E=""; ""; LET(dau; INT(E2:E) + $A$2; cuoi; INT(E2:E) + $B$2; x; (IF(F2:F < cuoi; F2:F; cuoi) - IF(E2:E > dau; E2:E; dau)) * 1440; IF(x > 0; x; 0))))` |
| K | Phút ca 2 | như J, đổi `$A$2`/`$B$2` thành `$A$3`/`$B$3` |
| L | Phút ca 3 | như J, đổi thành `$A$4`/`$B$4` |
| M | Phút ngoài ca | `=ARRAYFORMULA(IF(E2:E=""; ""; (F2:F - E2:E) * 1440 - J2:J - K2:K - L2:L))` |
| N | Làm việc trong ca | `=ARRAYFORMULA(IF(E2:E=""; ""; IF(G2:G - M2:M > 0; G2:G - M2:M; 0)))` |
| O | Cắt trong ca | `=ARRAYFORMULA(IF(E2:E=""; ""; IF(H2:H < N2:N; H2:H; N2:N)))` |

Ô **D2** (đổi "1.5" kiểu văn bản thành số ngay ở đây: cột máy dán vào bị Sheets hiểu nhầm thành ngày 1/5,
chỉ đọc qua `SUBSTITUTE` trên ô gốc mới ra đúng chữ hiển thị):

```
=ARRAYFORMULA(VSTACK(
  IFERROR(LET(f; FILTER('bullmer-1'!G2:J; ISNUMBER('bullmer-1'!G2:G); ISNUMBER('bullmer-1'!H2:H));
    HSTACK(IF(SEQUENCE(ROWS(f)); "bullmer-1"); CHOOSECOLS(f; 1; 2);
      VALUE(SUBSTITUTE(CHOOSECOLS(f; 3); "."; ",")); VALUE(SUBSTITUTE(CHOOSECOLS(f; 4); "."; ","))));
    HSTACK("bullmer-1"; ""; ""; ""; ""));
  IFERROR(LET(f; FILTER('bullmer-2'!G2:J; ISNUMBER('bullmer-2'!G2:G); ISNUMBER('bullmer-2'!H2:H));
    HSTACK(IF(SEQUENCE(ROWS(f)); "bullmer-2"); CHOOSECOLS(f; 1; 2);
      VALUE(SUBSTITUTE(CHOOSECOLS(f; 3); "."; ",")); VALUE(SUBSTITUTE(CHOOSECOLS(f; 4); "."; ","))));
    HSTACK("bullmer-2"; ""; ""; ""; ""))
))
```

Thêm máy mới: chép thêm 1 khối `IFERROR(...)` cho tab máy mới vào D2, và thêm id vào `BULLMER_IDS`
trong `src/data.ts` rồi deploy.

## Tab `bullmer-tinh`

Ô **A1**, cộng bảng trên theo máy + ngày, bỏ file chạy trọn ngoài ca:

```
=QUERY('bullmer-ca'!D1:O; "select D, I, sum(N), sum(O) where I <> '' and J + K + L > 0 group by D, I order by D, I label sum(N) 'Làm việc (phút)', sum(O) 'Cắt (phút)'"; 1)
```

Ô **G1**, bảng tổng tháng để cuối tháng chép sang `bullmer-thang`:

```
=QUERY(HSTACK(A2:A; ARRAYFORMULA(LEFT(B2:B; 7)); C2:C; D2:D); "select Col1, Col2, sum(Col3), sum(Col4) where Col2 <> '' group by Col1, Col2 label Col1 'Máy', Col2 'Tháng', sum(Col3) 'Làm việc', sum(Col4) 'Cắt'"; 0)
```

## Tab `bullmer-thang`

Cột: A Máy (`bullmer-1`) | B Tháng (`2026-11`, văn bản thuần) | C Hiệu suất (%, vd `74,0`). Mỗi máy mỗi tháng 1 dòng.

Cách chép: xem mục "Đầu tháng" ở trên. Nhập lại 1 tháng thì thêm dòng mới ở dưới, app lấy dòng dưới cùng.
