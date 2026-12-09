# FoxMate trên website activefox.vn — chat tư vấn khách

Khách bấm nút **Chat với FoxMate** (góc phải dưới, trên cụm Messenger/Zalo/hotline), tick đồng ý xử lý dữ liệu, rồi hỏi FoxMate về lớp
tập, dịch vụ, giá, cơ sở. Bot trả lời **chỉ từ tài liệu tư vấn** (CMS FoxMate, đối tượng "Khách mới"). Khách muốn để lại số điện
thoại thì bot ghi vào `registrations` (cùng đường với form đăng ký, có đủ bằng chứng đồng ý) và Google Sheet. Bot **không đặt lịch,
không báo thanh toán**: việc đó mời gọi hotline/Zalo.

Trạng thái (12/11/2026): code xong, đã xem thử cục bộ, **chưa deploy, chưa bật**. Mặc định TẮT ở hai lớp (xem "Công tắc").

## Luồng

```
Trình duyệt (FoxmateChatPanel) ──POST──▶ foxmateWebChat (Cloud Function, project website)
   tick đồng ý, sessionId                 │ kiểm origin, đồng ý, hạn mức phiên/IP/ngày
                                          ▼
                                    FoxMate /v1/chat (Cloud Run riêng tư, audience "new", conversationId web:<phiên>)
                                          │ trả { reply, handoff, leadSaved, lead? }
                                          ▼
                       lead? → Firestore registrations (+ Google Sheet)   |   trình duyệt chỉ nhận { reply, handoff, leadSaved }
```

Khóa API và quyền gọi FoxMate nằm ở hàm, không lộ ra trình duyệt. SĐT khách không bao giờ được trả ngược về trình duyệt.

## Công tắc (mặc định tắt, cần bật cả hai)

1. **Giao diện:** nút chat chỉ hiện khi build có `VITE_FOXMATE_WEBCHAT=on`. Build thường (`npm run build`) không có nút nào.
   Địa chỉ hàm lấy từ `VITE_FOXMATE_WEBCHAT_URL` (mặc định `https://asia-southeast1-project-fd90e58a-0f88-4e35-885.cloudfunctions.net/foxmateWebChat`).
2. **Hàm:** `WEBCHAT_ENABLED=true` trong `functions/.env`. Khác `true` thì hàm trả 503 "off" và widget hiện hotline/Zalo.

Tắt khẩn cấp: đặt `WEBCHAT_ENABLED=false` rồi `firebase deploy --only functions:foxmateWebChat` (nút chat vẫn hiện nhưng chỉ mời gọi hotline).

## Chống lạm dụng và trần chi phí (trong `functions/lib/webchat.js`)

| Giới hạn | Mặc định | Hết thì |
|---|---|---|
| Tin mỗi phiên chat | 30 | khách thấy lời mời gọi hotline/Zalo |
| Tin mỗi IP mỗi giờ (IP được băm, không lưu thô) | 40 | như trên |
| Tổng tin mỗi ngày của cả website | 1.500 (`WEBCHAT_DAILY_CAP`) | như trên |
| Độ dài một tin | 500 ký tự | cắt bớt |
| Số tin xử lý cùng lúc | 5 instance | xếp hàng |

Chỉ nhận request có `Origin` là activefox.vn, www.activefox.vn, hoặc địa chỉ/kênh xem thử của đúng project Firebase này
(`WEBCHAT_ALLOWED_ORIGINS` để thêm). Server **luôn** kiểm đồng ý dữ liệu, không chỉ widget.
Chưa có reCAPTCHA / App Check: có thể thêm nếu thấy bị bot spam.

## Việc cần làm trước khi bật (người có quyền)

Phần FoxMate (đã làm): `/v1/chat` trả kèm `lead` khi bot lưu liên hệ (deploy lên Cloud Run FoxMate).

1. **FoxMate production (khuyến nghị):** website thật nên dùng FoxMate production riêng (database + khóa riêng), không dùng staging.
   Bản thử có thể trỏ staging, nhưng khi ops thử CMS/deploy staging thì khách thấy ngay.
2. **Khóa Gemini có credit** (thẻ công ty) và đặt hạn mức tháng thấp ở Google AI Studio.
3. **Khóa API FoxMate cho website:** CMS FoxMate > Khóa API > tạo "website", chọn đối tượng **Khách mới**.
4. **Secret `FOXMATE_WEB_API_KEY`** trên project website (`project-fd90e58a-0f88-4e35-885`). Người làm tự chạy, không gửi giá trị qua chat:
   ```bash
   printf '%s' 'GIA_TRI' | gcloud secrets create FOXMATE_WEB_API_KEY --project=project-fd90e58a-0f88-4e35-885 --replication-policy=automatic --data-file=-
   ```
5. **Quyền gọi FoxMate riêng tư:** service account chạy hàm (mặc định `<số project>-compute@developer.gserviceaccount.com` của project website) cần
   `roles/run.invoker` trên dịch vụ `foxmate` (project FoxMate):
   ```bash
   gcloud run services add-iam-policy-binding foxmate --region=asia-southeast1 --project=<project FoxMate> \
     --member="serviceAccount:<SA của hàm>" --role="roles/run.invoker"
   ```
6. **Cấu hình** `functions/.env` (không phải bí mật): `FOXMATE_URL=<địa chỉ FoxMate>`, `FOXMATE_IAM_AUTH=true`, `WEBCHAT_ENABLED=true`,
   `WEBCHAT_SHEETS_WEBHOOK=<cùng giá trị VITE_GOOGLE_SHEETS_WEBHOOK>` (để lead chat vào cùng Google Sheet).
7. **Đăng ký hàm:** thêm dòng `Object.assign(exports, require('./webchat'));` vào cuối `functions/index.js`, rồi
   `firebase deploy --only functions:foxmateWebChat`.
8. **Kênh xem thử giao diện:** `VITE_FOXMATE_WEBCHAT=on npm run build` rồi `firebase hosting:channel:deploy foxmate-chat --expires 7d`.
   (Lưu ý quota Hosting của gói miễn phí từng đầy sau vài chục lần deploy, xem ghi chú dự án.)
9. **Nội dung:** ops duyệt lại các mục "Khách mới" trong CMS FoxMate (giá, khuyến mãi, giờ, cơ sở). Khách sẽ nghe đúng nội dung đó.
10. **Chính sách bảo mật:** `src/PrivacyPolicy.tsx` cần nói rõ có chatbot AI, nội dung chat được xử lý bằng AI và lưu để tư vấn.
    Widget đã dẫn link `/chinh-sach-bao-mat` và dùng `CONSENT_POLICY_VERSION`; đổi phiên bản này thì khách phải đồng ý lại.

## Giới hạn hiện tại

- Bot không đặt lịch, không xem lịch trống, không biết khách là ai (không xác thực). Chỉ tư vấn chung và xin liên hệ.
- Ảnh/file chưa hỗ trợ. Chat chỉ giữ trong phiên trình duyệt (đóng tab là bắt đầu lại phiên mới).
- Trang landing (`/landing/*`) và `/cms` không có nút chat.
- Cần khóa Gemini còn credit; hết credit thì khách thấy "mình đang bận" kèm hotline/Zalo.

## Test

```bash
node --test functions/test/webchat.test.js     # origin, đồng ý, hạn mức, lead, lỗi FoxMate
npm run lint                                   # tsc --noEmit
```

Phía FoxMate: `server/tests/app.test.ts` (trường `lead` của `/v1/chat`).
