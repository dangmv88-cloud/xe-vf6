/* Dữ liệu cho chế độ xem thử: 10 chuyến mẫu có sẵn trong file. */
(function (g) {
  const raw = [
    [46032, 1080, 1110, 'Grab', 0, 110000, 0, 5000, 0, 10], [46046, 540, 600, 'Khách lẻ', 1, 350000, 0, 0, 15000, 32],
    [46375, 480, 515, 'GSM', 0, 140000, 0, 0, 0, 12], [46382, 1020, 1090, 'Khách lẻ', 1, 400000, 20000, 0, 20000, 38],
    [46389, 430, 460, 'GSM', 0, 120000, 0, 10000, 0, 10], [46390, 1095, 1130, 'Grab', 1, 150000, 20000, 5000, 0, 13],
    [46392, 480, 570, 'Khách lẻ', 1, 500000, 50000, 0, 35000, 45], [46396, 1140, 1165, 'Grab', 0, 85000, 0, 0, 0, 7],
    [46397, 360, 465, 'Khách lẻ', 0, 650000, 0, 0, 45000, 60], [46403, 1260, 1300, 'GSM', 1, 180000, 10000, 10000, 10000, 16]];
  g.sampleData = () => ({
    trips: raw.map((r, i) => ({ row: i + 2, d: r[0], s: r[1], e: r[2], src: r[3], reg: !!r[4], inc: r[5], tip: r[6], bonus: r[7], toll: r[8], km: r[9], note: 'Dữ liệu mẫu' })),
    costs: [],
    settings: { target: 1e7, startMonth: 46388, fixed: [{ name: 'Bảo hiểm', year: null }, { name: 'Đăng kiểm', year: null }, { name: 'Phí đường bộ', year: null }, { name: 'Khấu hao xe (tùy chọn)', year: 0 }], warnRev: .1, warnCost: .2, near: .8, sources: ['GSM', 'Grab', 'Khách lẻ', 'Khác'], costTypes: ['Sạc điện', 'Bảo dưỡng/sửa chữa', 'Rửa xe', 'Khác'] },
    capacity: { trips: 3000, costs: 1000 }
  });
})(typeof window !== 'undefined' ? window : globalThis);
