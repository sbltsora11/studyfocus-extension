# Ẩn ưu đãi StudyFocus

Extension tự động ẩn thanh “Offer ends … Life Time Plan” trên https://studyfoc.us/pomodoro. Khi bạn liên kết Google Tasks, extension gọi Google Tasks API để đọc và cập nhật công việc trong tài khoản Google của bạn.

## Cài đặt trên Chrome hoặc Microsoft Edge

1. Mở `chrome://extensions` (Chrome) hoặc `edge://extensions` (Edge).
2. Bật **Developer mode** / **Chế độ dành cho nhà phát triển**.
3. Chọn **Load unpacked** / **Tải tiện ích đã giải nén**.
4. Chọn thư mục chứa các file `manifest.json` và `content.js` này.
5. Tải lại trang https://studyfoc.us/pomodoro.

Để hiện lại thanh ưu đãi, tắt hoặc xóa extension trong trang quản lý tiện ích. Nếu trang web đổi nội dung hoặc cấu trúc của thanh ưu đãi, extension có thể cần cập nhật.

## Việc hôm nay

Thêm việc ở bảng bên phải, chọn việc rồi bấm Start trên đồng hồ của trang. Extension cộng thời gian khi số trên đồng hồ thay đổi; bấm Pause sẽ dừng cộng. Có thể đánh dấu xong hoặc xóa việc. Danh sách và thời gian được lưu trên trình duyệt này, tách biệt với tài khoản StudyFocus. Thời gian chỉ được ghi khi trang đang mở và extension hoạt động.

Sau khi cập nhật extension, nhấn nút tải lại trên trang quản lý tiện ích và tải lại trang Pomodoro.

## Google Tasks trên Chrome

1. Tải extension như trên. Mở `chrome://extensions` và sao chép ID của extension.
2. Trong Google Cloud, chọn một dự án và bật [Google Tasks API](https://console.cloud.google.com/apis/library/tasks.googleapis.com). Trong Google Auth Platform, cấu hình màn hình cấp quyền và thêm phạm vi `https://www.googleapis.com/auth/tasks` trong **Data Access**. Nếu ứng dụng External đang ở chế độ Testing, thêm tài khoản Google dùng để thử vào danh sách **Test users**.
3. Trong **Clients**, tạo OAuth Client loại **Chrome Extension** với ID ở bước 1. Thay `YOUR_CLIENT_ID.apps.googleusercontent.com` trong `manifest.json` bằng Client ID vừa tạo. [Hướng dẫn OAuth cho Chrome Extension](https://developer.chrome.com/docs/extensions/how-to/integrate/oauth)
4. Tải lại extension và trang Pomodoro. Trong bảng **Việc hôm nay**, bấm **Sign in with Google** rồi cấp quyền. Sau khi liên kết, mở danh sách từ nút **Google Tasks**.

Extension sử dụng danh sách mặc định của tài khoản Google. Bảng hiển thị các việc chưa xong có hạn hôm nay, đã quá hạn hoặc chưa đặt hạn, cùng các việc đã hoàn thành hôm nay. Có thể thêm việc, đổi trạng thái hoàn thành và xóa trực tiếp trên Google Tasks. Việc mới có hạn hôm nay. Bấm **Làm mới** để lấy thay đổi từ Google.

Các việc đã tạo trên trình duyệt vẫn ở mục **Trên trình duyệt**. Thời gian Pomodoro của việc Google được lưu theo ngày trên trình duyệt. Nút **Hủy liên kết** ngừng truy cập Google Tasks từ extension và xóa thông tin liên kết trong trình duyệt. Bạn có thể thu hồi quyền đã cấp trong [cài đặt tài khoản Google](https://myaccount.google.com/connections).
