---
name: manager-agy
description: Mô hình quản lý và thực thi. Claude làm quản lý (lập kế hoạch, viết brief, duyệt kết quả), agy (Antigravity CLI, Gemini) làm người thực thi trong bản sao của dự án. Dùng khi người dùng muốn giao việc cho agy hoặc nói "cho agy làm", "giao agy", "agy executive".
---

# Quản lý giao việc cho agy

Claude là **quản lý**: quyết định làm gì, viết brief rõ ràng, đọc kỹ kết quả, chịu trách nhiệm về chất lượng, và là người duy nhất chạm vào dự án thật và dịch vụ thật. agy là **người thực thi**: làm đúng việc được giao, trong một bản sao tách biệt.

## Vì sao thiết kế như vậy
- agy chạy trong `..\agy-sandbox\homepage` (bản sao), **không** trong dự án thật. Bản sao không có `.env`, khóa, file chứng chỉ, `node_modules`, `.git`.
- agy bị cấm chạy `firebase`, `git push`, cài gói, sửa hạ tầng (xem `agents-rules.md`). Lần trước Antigravity từng tự đẩy giao diện lên bản thật, nên không cho nó tiếp xúc với dịch vụ thật.
- Không dùng `--dangerously-skip-permissions`.
- Kết quả chỉ vào dự án thật khi quản lý chép từng file đã đọc kỹ (`apply-agy.ps1`).

## Khi nào nên giao agy
Tốt: việc lặp lại hoặc khối lượng lớn nhưng đã rõ yêu cầu (viết nhiều bài theo skill `viet-bai-seo`, đổi chữ/copy hàng loạt, thêm trường dữ liệu theo mẫu có sẵn, viết test, dựng trang theo mẫu trang có sẵn).
Không giao: bảo mật, quyền truy cập, quy tắc Firestore/Storage, Cloud Functions, deploy, đụng dữ liệu thật, việc mơ hồ cần quyết định thiết kế, và mọi thứ liên quan khóa hoặc thông tin cá nhân khách hàng.

## Quy trình
1. **Lập kế hoạch** (quản lý): chia việc thành các phần nhỏ, độc lập, có tiêu chí hoàn thành kiểm được.
2. **Viết brief**: sao chép `task-template.md` thành `brief.md` (đặt ngoài `.agents`, ví dụ thư mục scratchpad). Ghi rõ phạm vi được sửa, ngoài phạm vi, tiêu chí hoàn thành. Brief mơ hồ thì kết quả mơ hồ.
3. **Giao việc**:
   ```
   powershell -ExecutionPolicy Bypass -File .agents\skills\manager-agy\scripts\delegate-agy.ps1 -Task <brief.md> -Mode accept-edits -Effort medium
   ```
   - `-Mode plan`: agy chỉ lập kế hoạch/đọc, không sửa file (dùng để thử hoặc để lấy ý kiến).
   - `-Mode accept-edits`: agy được sửa file trong bản sao.
   - `-Model <id>`: chọn mô hình (xem `agy models`). `-Effort low|medium|high|xhigh|max`.
   - Mặc định đồng bộ bản sao mới từ dự án thật trước mỗi lần chạy; thêm `-NoSync` để làm tiếp trên bản sao cũ.
4. **Duyệt (không được bỏ qua)**: đọc `agy-output.txt`, `changes.txt` và **toàn bộ** `changes.diff` trong thư mục lần chạy. Báo cáo của agy chỉ là lời khai, không phải bằng chứng: phải tự đọc diff.
   Kiểm: đúng phạm vi? có sửa thứ bị cấm không? có bịa số liệu/đường dẫn/hàm không? giữ phong cách code không? có lọt thông tin nhạy cảm không?
5. **Chép vào dự án thật** chỉ các file đã duyệt:
   ```
   powershell -ExecutionPolicy Bypass -File .agents\skills\manager-agy\scripts\apply-agy.ps1 -Files src\a.tsx,src\b.ts
   ```
   Script từ chối `firebase.json`, `firestore.rules`, `storage.rules`, `functions/index.js`, `.env*` và đường dẫn lạ.
6. **Kiểm tra trong dự án thật**: `npx tsc --noEmit -p .`, chạy test, xem trên bản chạy thử (preview) với thay đổi giao diện. Với bài viết: `validate-article.mjs`, `package-draft.mjs`.
7. **Việc cần quyền** (deploy, sửa hạ tầng, ghi dữ liệu thật) do quản lý làm, và chỉ khi người dùng nói rõ ("deploy đi").
8. Nếu agy làm sai hoặc làm thừa: sửa brief rồi giao lại phần đó, đừng tự "vá" lung tung nhiều vòng. Nếu agy làm lệch hai lần, tự làm.

## Lưu ý
- Nội dung bản sao (mã nguồn) được gửi tới dịch vụ Gemini của Google khi agy đọc file. Không đưa dữ liệu khách hàng, khóa hay thông tin nội bộ vào bản sao hoặc brief.
- Kết quả mỗi lần chạy lưu ở `..\agy-sandbox\_runs\<thời gian>\` để tra lại.
- agy không có `node_modules` nên không tự chạy build/test được; quản lý chạy kiểm tra trong dự án thật.
