# Bullmer trên Google Sheet

App chỉ đọc 2 tab: `bullmer-tinh` (số theo ngày, đã lọc ca) và `bullmer-thang` (tổng các tháng cũ).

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

## Đầu tháng: trước khi dán file tháng mới

1. Tab `bullmer-tinh`, bảng G:J: copy các dòng của tháng vừa xong (cả 2 máy).
2. Tab `bullmer-thang`, dán xuống dưới cùng bằng **chuột phải → Dán đặc biệt → Chỉ giá trị**.
3. Rồi mới làm các bước hằng ngày ở trên.

Quên bước này thì dán đè xong là mất số tháng cũ, TV hiện "–" cho tháng trước.

## Tab `bullmer-ca`

| | A | B |
|---|---|---|
| 1 | Bắt đầu | Kết thúc |
| 2 | 7:30 | 11:30 |
| 3 | 12:30 | 16:30 |
| 4 | 17:00 | 21:00 |

Thêm/bớt ca thì thêm/xoá dòng, công thức tự theo.

## Tab `bullmer-tinh`

Ô **A1**. Thêm máy mới: tạo tab trùng id máy, thêm tên tab vào `VSTACK("bullmer-1"; "bullmer-2")` bên dưới,
và thêm id vào `BULLMER_IDS` trong `src/data.ts` rồi deploy. Máy nào tính lỗi (đổi tên tab, đổi cột) thì
dòng của máy đó ghi `LỖI` ở cột Ngày và máy đó biến khỏi TV.

```
=ARRAYFORMULA(LET(
  ca; FILTER('bullmer-ca'!A2:B; 'bullmer-ca'!A2:A<>"");
  tinh; LAMBDA(may; IFERROR(LET(
    g; INDIRECT("'" & may & "'!G:J");
    d; FILTER(g; ISNUMBER(CHOOSECOLS(g; 1)); ISNUMBER(CHOOSECOLS(g; 2)));
    s; CHOOSECOLS(d; 1);
    ngay; INT(s);
    sm; (s - ngay) * 1440;
    em; (CHOOSECOLS(d; 2) - ngay) * 1440;
    lv; VALUE(SUBSTITUTE(CHOOSECOLS(d; 3); "."; ","));
    cat; VALUE(SUBSTITUTE(CHOOSECOLS(d; 4); "."; ","));
    trong; REDUCE(0 * sm; SEQUENCE(ROWS(ca)); LAMBDA(acc; k; LET(
      a; INDEX(ca; k; 1) * 1440;
      b; INDEX(ca; k; 2) * 1440;
      x; IF(em < b; em; b) - IF(sm > a; sm; a);
      acc + IF(x > 0; x; 0))));
    lvtru; lv - (em - sm - trong);
    lvca; IF(lvtru > 0; lvtru; 0);
    catca; IF(cat < lvca; cat; lvca);
    QUERY(FILTER(HSTACK(IF(ISNUMBER(s); may); TEXT(ngay; "yyyy-mm-dd"); lvca; catca); trong > 0);
      "select Col1, Col2, sum(Col3), sum(Col4) group by Col1, Col2 order by Col2 label sum(Col3) '', sum(Col4) ''"; 0)
  ); HSTACK(may; "LỖI"; ""; "")));
  REDUCE(HSTACK("Máy"; "Ngày"; "Làm việc (phút)"; "Cắt (phút)"); VSTACK("bullmer-1"; "bullmer-2");
    LAMBDA(acc; m; VSTACK(acc; tinh(m))))
))
```

Ô **G1**, bảng tổng tháng để cuối tháng chép sang `bullmer-thang`:

```
=QUERY(HSTACK(A2:A; ARRAYFORMULA(LEFT(B2:B; 7)); C2:C; D2:D); "select Col1, Col2, sum(Col3), sum(Col4) where Col2 <> '' group by Col1, Col2 label Col1 'Máy', Col2 'Tháng', sum(Col3) 'Làm việc', sum(Col4) 'Cắt'"; 0)
```

## Tab `bullmer-thang`

Cột: A Máy | B Tháng (`'2026-11`, văn bản) | C Làm việc | D Cắt. Mỗi máy mỗi tháng 1 dòng.

Cách chép: xem mục "Đầu tháng" ở trên. Nhập lại 1 tháng thì thêm dòng mới ở dưới, app lấy dòng dưới cùng.
