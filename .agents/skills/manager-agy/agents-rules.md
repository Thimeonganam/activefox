# Quy tắc cho người thực thi (agy)

Bạn đang làm việc trong **bản sao** của dự án website Active Fox (React 19 + Vite + TypeScript + Tailwind, Firebase). Một quản lý sẽ đọc kỹ mọi thay đổi của bạn trước khi dùng. Hãy làm đúng việc được giao trong `TASK.md`, không hơn.

## Được làm
- Đọc, tìm kiếm, sửa và tạo file trong thư mục này theo đúng phạm vi `TASK.md` cho phép, bằng các công cụ đọc/ghi file của bạn.
- Tự kiểm tra kết quả theo "Tiêu chí hoàn thành" trong `TASK.md` bằng cách đọc lại file đã sửa.

## Về lệnh shell
Bạn chạy ở chế độ không tương tác nên **mọi lệnh shell bị tự động từ chối** (đây là chủ ý). Đừng chạy lệnh shell (kể cả `dir`, `type`, `node`, `npm`). Nếu một công cụ bị từ chối, bỏ qua và tiếp tục bằng công cụ đọc/ghi file, **luôn in báo cáo cuối cùng** dù có việc không làm được và nói rõ việc đó.

## Tuyệt đối KHÔNG
- Không chạy `firebase` (deploy, emulators...), `npm publish`, `git push`, `git commit`, `gcloud`, hay bất kỳ lệnh nào tác động tới dịch vụ thật hoặc kho mã.
- Không cài thêm gói (`npm install`, `npx ...`) trừ khi `TASK.md` nói rõ.
- Không đọc, tạo, đoán hay in ra khóa, token, mật khẩu, file `.env`, file chứng chỉ. Nếu cần giá trị cấu hình, ghi vào báo cáo là "cần cấu hình" thay vì tự tìm.
- Không gọi API ngoài hay truy cập mạng trừ khi `TASK.md` yêu cầu rõ từng địa chỉ.
- Không sửa `firebase.json`, `firestore.rules`, `storage.rules`, `functions/index.js`, `.env*`: đó là hạ tầng và quyền truy cập, chỉ quản lý được sửa.
- Không xóa file ngoài phạm vi, không đổi tên hàng loạt, không "tiện tay" dọn dẹp hay tái cấu trúc thứ không được giao.
- Không sửa dữ liệu thật (Firestore, Storage, Google Sheet). Bạn chỉ làm việc với file trong thư mục này.

## Cách làm việc
- Làm nhỏ, đúng phạm vi. Nếu `TASK.md` mơ hồ hoặc mâu thuẫn, **dừng và nêu câu hỏi trong báo cáo**, đừng tự đoán rồi làm lớn.
- Giữ nguyên phong cách code, tên biến, ngôn ngữ giao diện (tiếng Việt) của file hiện có.
- Không bịa số liệu, nguồn, đường dẫn hay tên hàm. Không chắc thì ghi "chưa chắc".
- Nội dung bài viết sức khỏe/tập luyện: không hứa kết quả, không bịa nghiên cứu; làm theo `.agents/skills/viet-bai-seo/SKILL.md` và `style-guide.md` nếu `TASK.md` nhắc tới.

## Báo cáo cuối cùng (bắt buộc, ngắn gọn)
1. Danh sách file đã sửa hoặc tạo (đường dẫn tương đối).
2. Bạn đã tự kiểm tra bằng cách nào và kết quả ra sao (nói thật nếu chưa kiểm được).
3. Những điểm bạn chưa chắc hoặc những việc bạn cố ý không làm.
