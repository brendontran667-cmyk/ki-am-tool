# 🎼 Kí âm Tool

Website tạo bản kí âm (sheet nhạc) từ file nhạc bất kì.

**Dùng ngay:** https://brendontran667-cmyk.github.io/ki-am-tool/

## Tính năng

1. **Tải file nhạc lên** (MP3, WAV, OGG, FLAC, M4A…). Mọi xử lý chạy ngay trong trình duyệt, file không được gửi lên máy chủ nào.
2. **Tự động nhận diện nốt** bằng mô hình học máy [Basic Pitch](https://github.com/spotify/basic-pitch-ts) của Spotify (nhận được cả hợp âm).
3. **Tự đoán tempo, giọng (hóa biểu)**, lượng tử hóa trường độ và chia khóa Sol / khóa Fa. Có thể chỉnh tay mọi thông số.
4. **Xem trước bản kí âm**, sửa trực tiếp bằng cú pháp ABC.
5. **Mô phỏng nhạc cụ đánh lại** (piano, guitar, violin, sáo, organ…), nốt đang chơi được tô màu, có chỉnh tốc độ và lặp lại. Bấm vào nốt để nghe riêng nốt đó.
6. **Tải về**: PDF, SVG, MIDI (theo kí âm), MIDI gốc (đúng thời gian thực), WAV, ABC.

## Mẹo để có kết quả tốt

- Bản thu **một nhạc cụ** hoặc **giọng hát đơn** cho kết quả tốt nhất. Bài hát phối đầy đủ (nhiều nhạc cụ, trống) sẽ ra nhiều nốt nhiễu.
- Nếu thiếu nốt: giảm *Độ nhạy bắt nốt*. Nếu thừa nốt: tăng lên, hoặc tăng *Độ dài nốt tối thiểu*.
- Nếu trường độ trông lạ: nhập đúng tempo (BPM) và chọn lượng tử hóa *Móc đơn*.

## Chạy trên máy

```bash
npm install
npm run dev      # mở http://localhost:5173
npm run build    # xuất ra thư mục dist/
```

Mỗi lần đẩy code lên nhánh `main`, GitHub Actions tự build và đăng lên GitHub Pages.

## Mã nguồn

- `src/transcribe.js`: giải mã audio và chạy mô hình Basic Pitch.
- `src/notation.js`: đoán tempo, giọng, lượng tử hóa và viết ra kí âm ABC.
- `src/main.js`: giao diện, hiển thị và phát nhạc bằng [abcjs](https://www.abcjs.net), tải file.

Mô hình Basic Pitch © Spotify AB, giấy phép Apache-2.0.
