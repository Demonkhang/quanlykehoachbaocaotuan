/**
 * Danh mục chức năng, nhiệm vụ nghiệp vụ và cơ cấu tổ chức của 06 phòng chuyên môn
 * thuộc Ban Quản lý các Khu liên hợp xử lý chất thải Thành phố (MBS).
 */
export const MBS_DEPARTMENTS = [
  {
    code: 'VP',
    name: 'Văn phòng',
    decision: 'QĐ số 85/QĐ-BQLKLH (31/3/2026)',
    functions:
      'Tham mưu về văn thư, lưu trữ; tổ chức, nhân sự; thi đua, khen thưởng; cải cách hành chính; quản trị văn phòng; ứng dụng CNTT; dân vận chính quyền, quy chế dân chủ cơ sở; theo dõi, đôn đốc các phòng và giúp việc Đảng bộ bộ phận MBS.',
    duties: [
      'Tiếp nhận, xử lý văn bản đi/đến, quản lý con dấu và thiết bị lưu khóa bí mật.',
      'Theo dõi phần mềm Quản lý văn bản, quản lý hồ sơ viên chức; quản lý tài sản, phương tiện, hậu cần, bảo vệ, PCCC trụ sở.',
      'Cập nhật VBQPPL, kiểm tra pháp lý các quy trình, quy chế nội bộ; phối hợp xây dựng CSDL chuyên ngành.'
    ],
    subUnits: ['Văn thư - Lưu trữ', 'Tổ chức - Tổng hợp - Đảng vụ', 'Hành chính - Văn phòng (CNTT, quản trị, tạp vụ, lái xe, bảo vệ, phục vụ)']
  },
  {
    code: 'KHTC',
    name: 'Phòng Kế hoạch - Tài chính',
    decision: 'QĐ số 86/QĐ-BQLKLH (31/3/2026)',
    functions:
      'Tham mưu lập kế hoạch, chương trình công tác; theo dõi, đôn đốc thực hiện kế hoạch của các phòng; xây dựng phương án vốn sự nghiệp duy tu, sửa chữa; tổng hợp, thống kê và quản lý tài chính - kế toán.',
    duties: [
      'Lập kế hoạch công tác định kỳ; kế hoạch tài chính 05 năm, 03 năm và dự toán chi ngân sách hằng năm.',
      'Báo cáo tình hình kinh tế - xã hội, kết quả thực hiện nhiệm vụ định kỳ.',
      'Cập nhật tiến độ thực hiện, giải ngân vốn đầu tư công trên hệ thống; đề xuất kế hoạch đầu tư công trung hạn, hằng năm.',
      'Xây dựng quy chế chi tiêu nội bộ, thực hiện kế toán, chế độ chính sách nhân sự, quản lý sổ tài sản công và nguồn thu sự nghiệp.'
    ],
    subUnits: ['Kế hoạch - Tổng hợp', 'Bộ phận Kế toán - Tài chính']
  },
  {
    code: 'QLDA',
    name: 'Phòng Quản lý Dự án',
    decision: 'QĐ số 69/QĐ-BQLKLH (31/3/2026)',
    functions:
      'Thực hiện chức năng, nhiệm vụ, quyền hạn của Chủ đầu tư và tổ chức quản lý các dự án được giao; quản lý triển khai quy hoạch phân khu; phối hợp bồi thường GPMB, chuẩn bị quỹ đất cho các dự án xử lý chất thải trong Khu liên hợp.',
    duties: [
      'Quản lý xuyên suốt vòng đời dự án (từ chủ trương đầu tư, tiền khả thi, khả thi, thiết kế cơ sở, thẩm tra bản vẽ thi công/dự toán đến giám sát thi công và nghiệm thu bàn giao).',
      'Lập kế hoạch đầu tư công trung hạn lĩnh vực nông nghiệp, môi trường và các khu liên hợp.',
      'Tổ chức đấu thầu, đăng tải thông tin lên Hệ thống mạng đấu thầu quốc gia; quản lý hợp đồng, chi phí đầu tư, hồ sơ theo từng dự án và phối hợp xây dựng CSDL chuyên ngành.'
    ],
    subUnits: ['Bộ phận nghiệp vụ (quản lý dự án)', 'Bộ phận tổng hợp']
  },
  {
    code: 'KTMT',
    name: 'Phòng Kiểm tra Môi trường',
    decision: 'QĐ số 68/QĐ-BQLKLH',
    functions:
      'Giám sát hoạt động thu gom, vận chuyển chất thải rắn sinh hoạt (CTRSH), nguồn gốc chất thải và hoạt động trung chuyển đến khu xử lý tập trung.',
    duties: [
      'Lập hồ sơ nghiệm thu chất lượng cung ứng dịch vụ theo hợp đồng Sở NN&MT ký.',
      'Ứng dụng CNTT giám sát hoạt động trung chuyển, vận chuyển CTRSH; tham mưu điều phối khối lượng CTRSH từ các địa phương về trạm trung chuyển.',
      'Phối hợp kiểm tra tuân thủ quy định môi trường và xây dựng CSDL chuyên ngành.'
    ],
    subUnits: ['Giám sát cung ứng dịch vụ vệ sinh môi trường', 'Giám sát trực tuyến', 'Tổng hợp']
  },
  {
    code: 'GSKLH',
    name: 'Phòng Giám sát Khu liên hợp',
    decision: 'QĐ số 67/QĐ-BQLKLH (31/3/2026)',
    functions:
      'Giám sát chất lượng cung ứng dịch vụ sự nghiệp công; kiểm tra, giám sát sự tuân thủ bảo vệ môi trường đối với các dự án đầu tư hạ tầng và công trình xây dựng nhà máy xử lý chất thải trong các khu xử lý chất thải.',
    duties: [
      'Giám sát trực tiếp chất lượng cung ứng dịch vụ đối với từng cơ sở xử lý chất thải tại các Khu.',
      'Giám sát hoạt động của các cơ sở xử lý đảm bảo tuân thủ Luật Bảo vệ môi trường.',
      'Chủ trì, phối hợp lấy mẫu, phân tích thành phần môi trường tại cơ sở xử lý và tổng hợp báo cáo.'
    ],
    subUnits: []
  },
  {
    code: 'GSKL',
    name: 'Phòng Giám sát Khối lượng',
    decision: 'QĐ số 66/QĐ-BQLKLH (31/3/2026, hiệu lực 01/4/2026)',
    functions:
      'Phụ trách chuyên môn về giám sát hoạt động dịch vụ công ích đô thị tại hiện trường trạm cân, gắn với nhiệm vụ cung cấp dịch vụ giám sát và cân khối lượng CTRSH trong các Khu liên hợp xử lý chất thải của MBS.',
    duties: [
      'Giám sát hoạt động cân khối lượng CTRSH tại hiện trường trạm cân trong các Khu liên hợp xử lý chất thải.',
      'Đối chiếu, tổng hợp số liệu cân khối lượng CTRSH ra vào các bãi/nhà máy xử lý.'
    ],
    subUnits: ['Bộ phận Giám sát cân', 'Bộ phận Đối chiếu - Tổng hợp']
  }
];

export function formatMbsDepartmentsForPrompt() {
  return MBS_DEPARTMENTS.map(
    (d, idx) =>
      `${idx + 1}. [${d.code}] ${d.name} (${d.decision})\n` +
      `   - Chức năng: ${d.functions}\n` +
      `   - Nhiệm vụ chính:\n${d.duties.map((item) => `     + ${item}`).join('\n')}` +
      (d.subUnits.length > 0 ? `\n   - Bộ phận trực thuộc: ${d.subUnits.join('; ')}` : '')
  ).join('\n\n');
}
