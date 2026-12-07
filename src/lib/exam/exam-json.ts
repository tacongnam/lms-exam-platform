import type { QuestionType } from '@/types/exam';

export interface JsonOptionInput {
  label?: string;
  content: string;
  is_correct?: boolean;
  match_target?: string;
}

export interface JsonQuestionInput {
  type: QuestionType;
  prompt: string;
  points?: number;
  explanation?: string;
  options?: JsonOptionInput[];
  correct_value?: boolean;
  expected_value?: number;
  tolerance?: number;
  accepted_answers?: string[];
  blanks?: Record<string, string>;
  custom_score_map?: Record<string, number>;
}

export interface JsonSectionInput {
  title: string;
  description?: string;
  material_html?: string;
  questions: JsonQuestionInput[];
}

export interface ExamJsonPayload {
  title?: string;
  description?: string;
  duration_minutes?: number;
  sections: JsonSectionInput[];
}

const VALID_TYPES = new Set<string>([
  'text',
  'single_choice',
  'multiple_choice',
  'true_false',
  'numeric',
  'short_answer',
  'fill_in_blank',
  'drag_and_drop',
  'matching',
  'ordering',
  'essay',
  'external_link',
]);

export const SAMPLE_EXAM_JSON: ExamJsonPayload = {
  title: 'Đề mẫu đầy đủ tất cả các dạng bài',
  description: 'File JSON mẫu hỗ trợ nạp nhanh toàn bộ câu hỏi vào ScholarExam.',
  duration_minutes: 45,
  sections: [
    {
      title: 'Phần 1: Đọc hiểu & Trắc nghiệm',
      description: 'Bao gồm đoạn văn bản (text), trắc nghiệm, đúng/sai và điền khuyết.',
      material_html: '<p><b>Tài liệu đọc hiểu:</b> Số $\\pi \\approx 3.14$ là hằng số toán học quan trọng.</p>',
      questions: [
        {
          type: 'text',
          prompt: '<p><b>Đọc kỹ thông tin sau trước khi trả lời các câu hỏi bên dưới:</b> Hằng số $\\pi$ dùng để tính chu vi và diện tích hình tròn.</p>',
          points: 0,
        },
        {
          type: 'single_choice',
          prompt: 'Giá trị gần đúng của $\\pi$ đến 2 chữ số thập phân là bao nhiêu?',
          points: 1,
          explanation: 'Theo quy ước phổ thông $\\pi \\approx 3.14$.',
          options: [
            { label: 'A', content: '3.14', is_correct: true },
            { label: 'B', content: '3.12', is_correct: false },
            { label: 'C', content: '3.41', is_correct: false },
            { label: 'D', content: '2.71', is_correct: false },
          ],
        },
        {
          type: 'multiple_choice',
          prompt: 'Chọn các số nguyên tố trong danh sách sau:',
          points: 2,
          options: [
            { label: 'A', content: '2', is_correct: true },
            { label: 'B', content: '3', is_correct: true },
            { label: 'C', content: '4', is_correct: false },
            { label: 'D', content: '5', is_correct: true },
          ],
        },
        {
          type: 'true_false',
          prompt: 'Xét tính đúng sai của các mệnh đề sau (thang điểm THPT Quốc gia):',
          points: 1,
          custom_score_map: { '1': 0.1, '2': 0.25, '3': 0.5, '4': 1.0 },
          options: [
            { label: 'a', content: 'Số 2 là số nguyên tố chẵn duy nhất.', is_correct: true },
            { label: 'b', content: 'Số 1 là số nguyên tố.', is_correct: false },
            { label: 'c', content: 'Mọi số nguyên tố lớn hơn 2 đều là số lẻ.', is_correct: true },
            { label: 'd', content: 'Số 9 là số nguyên tố.', is_correct: false },
          ],
        },
        {
          type: 'numeric',
          prompt: 'Tính giá trị của $15 \\times 4$:',
          points: 1,
          expected_value: 60,
          tolerance: 0,
        },
        {
          type: 'short_answer',
          prompt: 'Thủ đô của Việt Nam là gì?',
          points: 1,
          accepted_answers: ['Hà Nội', 'Ha Noi'],
        },
        {
          type: 'fill_in_blank',
          prompt: 'Số pi xấp xỉ [A] và công thức chu vi hình tròn là $C = 2\\pi r$ với $r$ là [B].',
          points: 2,
          blanks: {
            A: '3.14',
            B: 'bán kính',
          },
        },
      ],
    },
    {
      title: 'Phần 2: Kéo thả, Sắp xếp & Tự luận',
      description: 'Bao gồm matching, ordering, tự luận và liên kết ngoài.',
      questions: [
        {
          type: 'matching',
          prompt: 'Nối quốc gia với thủ đô tương ứng:',
          points: 2,
          options: [
            { content: 'Việt Nam', match_target: 'Hà Nội' },
            { content: 'Nhật Bản', match_target: 'Tokyo' },
            { content: 'Pháp', match_target: 'Paris' },
          ],
        },
        {
          type: 'ordering',
          prompt: 'Sắp xếp các bước giải phương trình bậc nhất $ax + b = 0$ ($a \\neq 0$):',
          points: 2,
          options: [
            { content: 'Chuyển hằng số b sang vế phải' },
            { content: 'Chia cả hai vế cho a' },
            { content: 'Kết luận nghiệm x = -b/a' },
          ],
        },
        {
          type: 'essay',
          prompt: 'Trình bày cảm nhận của em về ứng dụng của Toán học trong đời sống.',
          points: 3,
        },
        {
          type: 'external_link',
          prompt: 'Dán đường dẫn bài thuyết trình (Google Slides / Canva) của bạn:',
          points: 2,
        },
      ],
    },
  ],
};

export function parseAndValidateExamJson(rawText: string): {
  data?: ExamJsonPayload;
  error?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { error: 'Cú pháp JSON không hợp lệ. Vui lòng kiểm tra lại dấu ngoặc hoặc dấu phẩy.' };
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as ExamJsonPayload).sections)) {
    return { error: 'JSON phải là một đối tượng chứa mảng "sections".' };
  }

  const payload = parsed as ExamJsonPayload;
  for (let si = 0; si < payload.sections.length; si++) {
    const sec = payload.sections[si];
    if (!sec.title || !Array.isArray(sec.questions)) {
      return { error: `Phần ${si + 1} phải có "title" và mảng "questions".` };
    }
    for (let qi = 0; qi < sec.questions.length; qi++) {
      const q = sec.questions[qi];
      if (!q.type || !VALID_TYPES.has(q.type)) {
        return { error: `Câu ${qi + 1} trong "${sec.title}" có dạng bài không hợp lệ: "${q.type}".` };
      }
      if (!q.prompt) {
        return { error: `Câu ${qi + 1} trong "${sec.title}" bị thiếu "prompt".` };
      }
    }
  }

  return { data: payload };
}
