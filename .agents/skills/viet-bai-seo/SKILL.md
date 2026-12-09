---
name: viet-bai-seo
description: Viết bài blog SEO/GEO cho website Active Fox (activefox.vn) theo một chủ đề, chọn ảnh từ thư mục ảnh của Active Fox (Google Drive đã đồng bộ về máy), rồi đóng gói thành bản nháp để nhập vào CMS. Dùng khi được yêu cầu "viết bài blog về ...", "viết bài SEO cho từ khóa ...", "làm bài mới cho blog".
---

# Viết bài blog SEO cho Active Fox

Kết quả cuối cùng là **bản nháp** (thư mục `blog-drafts/<slug>/` gồm `article.json` + ảnh). Người duyệt vào CMS
(`/cms` → tab Blog → **Nhập bài từ AI**), chọn tất cả file trong thư mục đó, đọc lại, sửa nếu cần rồi bấm
**Xuất bản**. Agent **không bao giờ** tự đăng bài lên website.

## Thông tin cần có trước khi viết
1. **Chủ đề** và **từ khóa chính** (ví dụ chủ đề "massage cho người chạy bộ", từ khóa "massage thể thao cho runner").
   Thiếu từ khóa thì tự đề xuất 1 từ khóa theo chủ đề và nói rõ cho người dùng.
2. **Thư mục ảnh** (đường dẫn thư mục Google Drive đã đồng bộ về máy). Hỏi nếu chưa biết.
3. Chuyên mục: `TẬP LUYỆN`, `MASSAGE` hoặc `PHỤC HỒI`.

## Khi người dùng nói "viết bài kế tiếp trong plan" / "viết bài số N"
Không đọc cả file plan. Dùng script (chỉ trả 1 dòng, đã tự điền ô gộp và đổi tên bộ môn thành đường dẫn trang):
- Bài kế tiếp: `node .agents/skills/viet-bai-seo/scripts/read-plan.mjs "<file plan.csv>"`
- Bài theo STT: thêm `--row N`. Xem còn bài nào: thêm `--list`.
- Mẫu cột chuẩn: `seo-plan-template.csv`. Bảng đối chiếu pillar → chuyên mục/trang: `plan-map.json`.
Dùng kết quả làm đầu vào: `topic` → tiêu đề gốc, `mainKeyword` → focusKeyword, `secondaryKeywords` → từ khóa phụ
rải tự nhiên, `searchIntent` quyết định dạng bài (định nghĩa / so sánh / hướng dẫn), `note` là dặn riêng cho bài,
`internalLinkTargets` là các trang BẮT BUỘC có link nội bộ, `suggestedCategory` → category. Cuối cùng nhắc người dùng đổi
Trạng thái dòng đó thành "ĐÃ SOẠN NHÁP" (agent không sửa được Google Sheet). Nếu có `unknownLinkNames` thì hỏi lại người dùng.

## Quy trình
1. **Ảnh: lấy từ THƯ VIỆN ẢNH trên CMS** (CMS > Thư viện ảnh; nhân viên tải ảnh lên đó, ảnh nằm trên cloud, không chiếm ổ cứng).
   Chỉ có ảnh đã tick "được phép đăng". Làm theo thứ tự RẺ → ĐẮT, dừng ở bước nào đủ ảnh:
   a. Lấy danh sách (chỉ chữ, không tải ảnh):
      `node .agents/skills/viet-bai-seo/scripts/fetch-library.mjs`
   b. Tìm bằng chữ, KHÔNG nhìn ảnh:
      `node .agents/skills/viet-bai-seo/scripts/find-images.mjs massage "the thao" --limit 12`
   c. Chỉ khi cần chọn giữa nhiều ảnh: thêm `--sheet`, xem 1 tấm contact sheet (≈1–2 nghìn token), rồi chọn.
   d. Ảnh được chọn tự tải về lúc `package-draft.mjs` đóng gói bài (chỉ đúng vài ảnh dùng trong bài).
   Caption/alt: ưu tiên caption có sẵn trong thư viện; chỉ viết thêm alt cho ảnh chọn. Không quét Google Drive/Photos.
   Nếu thư viện chưa có ảnh hợp chủ đề: báo người dùng nhờ bổ sung ảnh vào CMS > Thư viện ảnh.
   (Cách dự phòng nếu mất mạng: thư mục máy `C:\Users\ha\Downloads\anh-blog` + `catalog-images.mjs`.)
2. **Kiểm tra bài đã có (bắt buộc, trước khi viết)** để không viết trùng và để chọn link nội bộ:
   a. `node .agents/skills/viet-bai-seo/scripts/fetch-posts.mjs` (lấy danh sách bài đã đăng, chỉ chữ).
   b. `node .agents/skills/viet-bai-seo/scripts/find-posts.mjs "<từ khóa chính>" "<từ phụ>"`.
      - Nếu có dòng `[TRÙNG]` hoặc `[GẦN GIỐNG]`: **dừng và hỏi người dùng** (cập nhật bài cũ, hay đổi góc nhìn/từ khóa
        khác cho bài mới). Hai bài cùng từ khóa sẽ tranh thứ hạng của nhau. Không tự viết trùng.
      - Mục "Bài nên gắn link nội bộ" là danh sách link `/blog/...` **có thật**: chọn 1–3 bài sát nghĩa nhất.
3. **Tìm hiểu chủ đề**: tìm nguồn đáng tin (hướng dẫn chuyên môn, nghiên cứu, tổ chức y tế/thể thao) để lấy ý và
   số liệu. Chỉ dùng thông tin kiểm chứng được; ghi nguồn ngay trong câu (WHO 2020, ACSM...). Không đọc cả loạt bài cũ.
4. **Viết `blog-drafts/<slug>/article.json`** theo định dạng bên dưới.
5. **Chọn ảnh** từ catalog: ảnh bìa + 2–4 ảnh trong bài, hợp ngữ cảnh đoạn văn, ưu tiên ảnh thật của Active Fox
   (phòng tập, HLV, KTV, lớp học). Không dùng ảnh mặt người nhận diện được nếu caption cho thấy là khách hàng
   (chưa có sự đồng ý). Mỗi ảnh có `alt` mô tả đúng ảnh, tự nhiên, có thể chứa từ khóa nếu hợp lý.
6. **Kiểm tra**: `node .agents/skills/viet-bai-seo/scripts/validate-article.mjs blog-drafts/<slug>/article.json`
   Sửa hết LỖI; cân nhắc từng cảnh báo. Script chặn: slug trùng bài đã đăng, link `/blog/...` không có thật, tự link chính
   mình, khẳng định tuyệt đối về sức khỏe ("chữa khỏi", "đảm bảo giảm"...). Script cảnh báo: câu quá dài, số liệu/nghiên cứu
   chưa nêu nguồn, nhắc giá/ưu đãi, giọng văn sai guide. Nếu cảnh báo "số liệu chưa nêu nguồn": thêm nguồn thật hoặc bỏ số liệu,
   không bịa nguồn. Mục "CẦN NGƯỜI DUYỆT KIỂM TRA" được lưu vào `review-notes.json` và hiện thành checklist trong CMS.
7. **Đóng gói**: `node .agents/skills/viet-bai-seo/scripts/package-draft.mjs blog-drafts/<slug>/article.json`
   (tự kiểm tra lại, nén ảnh vào thư mục bài).
8. Báo người dùng: đường dẫn thư mục, từ khóa chính, số chữ, các điểm **cần người duyệt kiểm tra kỹ** (số liệu,
   khẳng định về sức khỏe, giá/ưu đãi nếu có). Nhắc rõ: **bài vào CMS ở dạng nháp và CMS không cho xuất bản cho tới khi
   một người đọc, tick checklist và ghi tên người duyệt** (tên này hiện dưới tiêu đề bài trên website). Khuyến nghị người
   duyệt là HLV/chuyên gia, nhất là bài về chấn thương, dinh dưỡng, tần suất tập.

## Soạn nhanh bằng file chữ (đỡ phải thoát ký tự JSON)
Có thể viết bài dạng `.md` đơn giản (phần đầu `khóa: giá trị`, dòng `---`, rồi các khối `@@tldr`, `@@h2 Tiêu đề`, `@@text`,
`@@img <id> | medium | alt | chú thích`, `@@table`, `@@faq Câu hỏi?`) và chuyển bằng
`node .agents/skills/viet-bai-seo/scripts/md2article.mjs <file.md>` (xem đầu file script để biết cú pháp). Sau đó validate và đóng gói như bình thường.

## Định dạng `article.json`
```json
{
  "slug": "massage-the-thao-cho-nguoi-chay-bo",
  "title": "Massage thể thao cho người chạy bộ: khi nào nên làm và làm bao lâu một lần?",
  "category": "MASSAGE",
  "excerpt": "Mô tả 1–2 câu hiện ở danh sách blog (≤ 300 ký tự).",
  "readTime": "6 phút đọc",
  "metaTitle": "≤ 60 ký tự, chứa từ khóa chính",
  "metaDesc": "≤ 160 ký tự, chứa từ khóa chính, có lý do để bấm vào",
  "focusKeyword": "massage thể thao cho runner",
  "cover": { "catalogId": 12, "alt": "mô tả ảnh bìa", "caption": "", "source": "Active Fox" },
  "blocks": [
    { "type": "tldr", "value": "Tóm tắt 2–3 câu trả lời thẳng vào câu hỏi của bài." },
    { "type": "text", "value": "Đoạn văn. Hỗ trợ **in đậm**, [link](/dich-vu/massage-tri-lieu) và danh sách bắt đầu bằng '- '." },
    { "type": "heading", "headingType": "h2", "value": "Tiêu đề mục" },
    { "type": "image", "catalogId": 31, "alt": "mô tả ảnh", "caption": "chú thích", "width": "medium", "alignment": "center" },
    { "type": "quote", "value": "Trích dẫn nổi bật" },
    { "type": "card_grid", "cards": [{ "title": "Ý 1", "description": "mô tả ngắn" }] },
    { "type": "table", "table": { "header": ["Cột A", "Cột B"], "rows": [["a1", "b1"], ["a2", "b2"]] } },
    { "type": "faq", "value": "Câu hỏi?", "answer": "Trả lời ngắn 2–3 câu." }
  ]
}
```
- Ảnh tham chiếu bằng `catalogId` (id trong catalog.json) hoặc `rel`. Script đóng gói sẽ thêm `file`.
- `width`: `small` | `medium` | `full`. `headingType`: `h2` | `h3`.
- Link nội bộ **chỉ** dùng đường dẫn có thật (link `/blog/...` lấy từ kết quả `find-posts.mjs`, validator sẽ báo lỗi nếu không có): `/`, `/bo-mon/fox-strength`, `/bo-mon/fox-run`, `/bo-mon/do-khop`,
  `/bo-mon/hybrid-training`, `/bo-mon/hyrox`, `/bo-mon/next-gen-foundation`, `/dich-vu`, `/dich-vu/group-training`,
  `/dich-vu/gym`, `/dich-vu/massage-tri-lieu`, `/dich-vu/ice-bath`, `/dich-vu/cong-nghe-cao`, `/tri-lieu`,
  `/huan-luyen-vien`, `/lich-tap`, `/blog`, hoặc `/blog/<slug>` của một bài **đã tồn tại**.
- Tổng nội dung ≤ 48.000 ký tự (giới hạn CMS 50.000).

## Quyền riêng tư ảnh (bắt buộc)
Nhiều thư mục trong Drive đặt tên theo người (khách hàng, HLV, KOL, đối tác). Theo Luật Bảo vệ dữ liệu cá nhân, ảnh
nhận diện được một người chỉ được đăng khi có sự đồng ý của họ.
- Chỉ dùng ảnh trong **danh sách thư mục được phép** do người dùng xác nhận (ví dụ: ảnh phòng tập, dịch vụ, lớp học
  chung, HLV/KTV của Active Fox đã đồng ý). Lưu danh sách vào `blog-drafts/_catalog/allowed-folders.txt` (mỗi dòng
  một tên thư mục) và chỉ chọn trong đó. Chưa có file này thì **hỏi người dùng** trước khi chọn ảnh.
- Thư mục tên cá nhân (kiểu "ANH MINH", "CHỊ SAN") coi là chưa được phép cho tới khi người dùng nói rõ.
- Khi ảnh có người, ghi trong báo cáo cuối "ảnh #id có người, cần xác nhận đã có đồng ý".

## Chuẩn nội dung
- **Trước khi viết, đọc `style-guide.md`** (cùng thư mục skill): giọng văn và cấu trúc rút từ 3 bài hay nhất của website. Học giọng, **không chép câu chữ** các bài mẫu. Chỉ khi cần so cách triển khai mới đọc thêm 1 bài mẫu (không đọc cả loạt bài cũ).
- **Tiếng Việt tự nhiên**, giọng chuyên gia thân thiện của Active Fox; xưng "chúng tôi/Active Fox" khi nói về
  dịch vụ. Không văn mẫu, không lặp ý, không câu rỗng kiểu "trong thời đại ngày nay".
- **Độ dài** 1.200–1.800 chữ cho bài chuyên sâu. Mở bài bằng khối `tldr`. Ít nhất 4 mục H2, 3–5 FAQ (câu hỏi
  người thật hay tìm), ít nhất 1 bảng khi có so sánh/liệt kê số liệu.
- **Từ khóa**: có trong title, đoạn đầu, 1–2 tiêu đề H2, metaTitle/metaDesc, alt ảnh bìa; mật độ ≲ 1–2%, tránh
  nhồi. Dùng thêm từ liên quan/đồng nghĩa.
- **Link nội bộ** ≥ 3: 1–2 trang dịch vụ/bộ môn liên quan + 1–2 bài blog khác, anchor text tự nhiên (không phải
  "bấm vào đây"). Đặt link dịch vụ ở chỗ người đọc có nhu cầu thật.
- **Sức khỏe & y tế (rất quan trọng)**:
  - Không bịa nghiên cứu, số liệu, tên bác sĩ, chứng chỉ. Không chắc thì bỏ hoặc diễn đạt thận trọng.
  - Không hứa chữa khỏi, không dùng từ tuyệt đối ("chữa dứt điểm", "100%"). Dùng "có thể hỗ trợ", "giúp giảm cảm giác".
  - Với đau kéo dài, tê, chấn thương nặng, bệnh nền: khuyên đi khám bác sĩ; massage/tập luyện chỉ hỗ trợ.
  - Không đưa chẩn đoán hoặc liều lượng điều trị y khoa.
- **Giá, ưu đãi, lịch**: không ghi trong bài (dễ lỗi thời) trừ khi người dùng cung cấp rõ; nếu có phải báo người
  duyệt kiểm tra. Hiện chương trình tập thử là 59k/buổi (không ghi cứng trong bài blog).
- **Người thật trong ảnh/câu chuyện**: không bịa lời chứng thực khách hàng hay tên người.
- Cuối bài có đoạn mời hành động nhẹ (đặt lịch/tập thử) kèm link nội bộ phù hợp; không ép bán.

## Việc agent KHÔNG làm
- Không đăng/xuất bản bài, không ghi vào database hay deploy website. Chỉ tạo file trong `blog-drafts/`.
- Không tự điền hoặc giả lập bước "người duyệt" (tên người duyệt, tick checklist). Đó là việc của con người trong CMS.
- Không dùng ảnh ngoài thư mục ảnh đã chỉ định (trừ khi người dùng yêu cầu ảnh stock và ghi rõ nguồn/bản quyền).
