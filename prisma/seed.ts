import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Bắt đầu khởi tạo dữ liệu mẫu cho Lớp Ngữ Văn (RBAC: TEACHER / STUDENT)...");

  const class12 = await prisma.classGroup.upsert({
    where: { name: "Lớp Văn 12 — Ôn thi THPT" },
    update: { gradeLevel: "12", classCode: "12-A" },
    create: {
      name: "Lớp Văn 12 — Ôn thi THPT",
      gradeLevel: "12",
      classCode: "12-A",
      description:
        "Chuyên sâu Đọc hiểu, Nghị luận xã hội và Nghị luận văn học theo cấu trúc đề thi mới.",
      schedule: "Thứ 3 & Thứ 5 (19:30 – 21:00)",
    },
  });

  await prisma.classGroup.upsert({
    where: { name: "Lớp 12-B — Ôn thi THPT" },
    update: { gradeLevel: "12", classCode: "12-B" },
    create: {
      name: "Lớp 12-B — Ôn thi THPT",
      gradeLevel: "12",
      classCode: "12-B",
      description: "Ca luyện đề & chữa bài viết Ngữ văn 12 (nhóm B).",
      schedule: "Thứ 2 & Thứ 6 (19:30 – 21:00)",
    },
  });

  const class9 = await prisma.classGroup.upsert({
    where: { name: "Lớp Văn 9 — Luyện thi vào 10" },
    update: { gradeLevel: "9", classCode: "9-A" },
    create: {
      name: "Lớp Văn 9 — Luyện thi vào 10",
      gradeLevel: "9",
      classCode: "9-A",
      description:
        "Nắm chắc nền tảng tác phẩm trọng tâm, kỹ năng phân tích thơ, truyện và viết đoạn văn nghị luận.",
      schedule: "Thứ 4 & Thứ 7 (18:00 – 19:30)",
    },
  });

  const teacherPassword = await bcrypt.hash("admin123", 10);
  const studentPassword = await bcrypt.hash("123456", 10);

  await prisma.user.upsert({
    where: { username: "giaovien" },
    update: { role: "TEACHER" },
    create: {
      fullName: "Cô Nguyễn Minh Anh",
      username: "giaovien",
      email: "giaovien@lopnguvan.vn",
      passwordHash: teacherPassword,
      role: "TEACHER",
      isActive: true,
    },
  });

  const student1 = await prisma.user.upsert({
    where: { username: "hocsinh1" },
    update: {},
    create: {
      fullName: "Trần Bảo Ngọc",
      username: "hocsinh1",
      email: "baongoc@hocsinh.vn",
      passwordHash: studentPassword,
      role: "STUDENT",
      isActive: true,
      classGroupId: class12.id,
    },
  });

  await prisma.user.upsert({
    where: { username: "hocsinh2" },
    update: {},
    create: {
      fullName: "Lê Minh Khang",
      username: "hocsinh2",
      email: "minhkhang@hocsinh.vn",
      passwordHash: studentPassword,
      role: "STUDENT",
      isActive: true,
      classGroupId: class12.id,
    },
  });

  await prisma.user.upsert({
    where: { username: "hocsinh3" },
    update: {},
    create: {
      fullName: "Phạm Thảo Vy",
      username: "hocsinh3",
      email: "thaovy@hocsinh.vn",
      passwordHash: studentPassword,
      role: "STUDENT",
      isActive: true,
      classGroupId: class9.id,
    },
  });

  const existingCourses = await prisma.course.count();
  if (existingCourses === 0) {
    const course1 = await prisma.course.create({
      data: {
        title: "Chuyên đề 1: Kỹ năng Đọc hiểu Văn bản & Biện pháp Tu từ",
        description:
          "Hệ thống hóa các phương thức biểu đạt, phong cách ngôn ngữ, thể thơ và cách trả lời câu hỏi đọc hiểu đạt điểm tối đa.",
        order: 1,
        isPublic: true,
        classGroupId: class12.id,
        lessons: {
          create: [
            {
              title: "Bài 1: Nhận diện Phương thức biểu đạt & Thể thơ",
              order: 1,
              youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              isPublic: true,
              summaryMarkdown: `### 1. Sáu phương thức biểu đạt chính
- **Tự sự**: Trình bày diễn biến sự việc, có nhân vật và cốt truyện.
- **Miêu tả**: Tái hiện trạng thái, đặc điểm, tính chất của sự vật, con người.
- **Biểu cảm**: Bày tỏ trực tiếp hoặc gián tiếp tình cảm, cảm xúc.
- **Thuyết minh**: Trình bày tri thức khách quan, chính xác về đối tượng.
- **Nghị luận**: Trình bày quan điểm, luận điểm bằng lí lẽ và dẫn chứng.
- **Hành chính – công vụ**: Văn bản giao tiếp giữa Nhà nước với nhân dân.

### 2. Mẹo làm bài nhanh
> Luôn đọc kỹ **yêu cầu đề**: hỏi *phương thức biểu đạt chính* thì chỉ trả lời **duy nhất 1 phương thức**.`,
              materials: {
                create: [
                  {
                    title: "Sơ đồ tư duy 6 Phương thức biểu đạt (PDF)",
                    category: "LESSON_PLAN",
                    driveUrl:
                      "https://drive.google.com/file/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/view",
                    driveFileId: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
                    description: "Tài liệu tóm tắt 1 trang dễ in và dán bàn học.",
                    isPublic: true,
                  },
                  {
                    title: "Phiếu bài tập Đọc hiểu số 01 (Word/PDF)",
                    category: "WORKSHEET",
                    driveUrl:
                      "https://drive.google.com/file/d/1SampleInternalWorksheet01/view",
                    driveFileId: "1SampleInternalWorksheet01",
                    description: "10 ngữ liệu đọc hiểu kèm câu hỏi tự luyện.",
                    isPublic: false,
                  },
                ],
              },
            },
            {
              title: "Bài 2: Phân tích tác dụng Biện pháp tu từ chuẩn barem",
              order: 2,
              youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              isPublic: false,
              summaryMarkdown: `### Công thức 3 bước trả lời câu hỏi Biện pháp tu từ
1. **Gọi tên & chỉ rõ từ ngữ/hình ảnh** chứa biện pháp tu từ.
2. **Tác dụng về nghệ thuật**: Làm cho câu văn/câu thơ thêm sinh động, gợi hình, gợi cảm, tạo nhịp điệu...
3. **Tác dụng về nội dung**: Nhấn mạnh điều gì? Thể hiện thái độ, tình cảm gì của tác giả?`,
              materials: {
                create: [
                  {
                    title: "Giáo án Biện pháp tu từ & Ví dụ minh họa",
                    category: "LESSON_PLAN",
                    driveUrl:
                      "https://drive.google.com/file/d/1SampleInternalLessonPlan02/view",
                    driveFileId: "1SampleInternalLessonPlan02",
                    description: "Tổng hợp 12 biện pháp tu từ thường gặp nhất trong đề thi.",
                    isPublic: false,
                  },
                ],
              },
            },
          ],
        },
      },
    });

    await prisma.course.create({
      data: {
        title: "Chuyên đề 2: Văn học Hiện đại & Nghị luận Văn học",
        description:
          "Phân tích chuyên sâu các tác phẩm truyện ngắn, thơ hiện đại và kỹ thuật lập dàn ý bài văn nghị luận giàu cảm xúc.",
        order: 2,
        isPublic: false,
        classGroupId: class12.id,
        lessons: {
          create: [
            {
              title: "Bài 1: Dẫn nhập & Mở bài ấn tượng cho bài Nghị luận Văn học",
              order: 1,
              youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              isPublic: false,
              summaryMarkdown: `### 3 cách mở bài gián tiếp ghi điểm cao
- **Đi từ nhận định lí luận văn học**: Trích dẫn ngắn gọn một nhận định phù hợp về thơ/truyện, rồi dẫn vào tác giả, tác phẩm.
- **Đi từ đề tài/cảm hứng chung**: So sánh hoặc đặt tác phẩm trong dòng chảy văn học cùng giai đoạn.
- **Đi từ hình tượng nghệ thuật**: Khơi gợi hình ảnh trung tâm xuyên suốt tác phẩm.`,
            },
          ],
        },
      },
    });

    await prisma.material.createMany({
      data: [
        {
          title: "Bộ 5 Đề thi thử Ngữ văn THPT 2026 (Cấu trúc mới)",
          category: "MOCK_EXAM",
          driveUrl: "https://drive.google.com/drive/folders/sample-public-exams",
          description:
            "Kèm hướng dẫn chấm chi tiết và bảng phân bổ thời gian làm bài 120 phút.",
          isPublic: true,
        },
        {
          title: "Tuyển tập 30 Nhận định Lí luận Văn học dễ áp dụng",
          category: "LESSON_PLAN",
          driveUrl: "https://drive.google.com/drive/folders/sample-public-theory",
          description:
            "Phân loại theo chủ đề: Thơ ca, Truyện ngắn, Chức năng văn học và Phong cách nghệ sĩ.",
          isPublic: true,
        },
        {
          title: "Đề luyện tập Đọc hiểu & Nghị luận xã hội (Lớp 9 lên 10)",
          category: "MOCK_EXAM",
          driveUrl: "https://drive.google.com/drive/folders/sample-public-grade9",
          description:
            "Dành cho học sinh lớp 9 muốn kiểm tra nhanh năng lực viết đoạn văn 200 chữ.",
          isPublic: true,
        },
      ],
    });

    const quiz1 = await prisma.quiz.create({
      data: {
        courseId: course1.id,
        title: "Bài kiểm tra trắc nghiệm: Kiến thức Đọc hiểu & Tu từ (Số 01)",
        description:
          "Ôn tập nhanh về phương thức biểu đạt, biện pháp tu từ và kiến thức văn học nền tảng.",
        durationMinutes: 10,
        maxAttempts: 3,
        isPublic: false,
        questions: {
          create: [
            {
              order: 1,
              contentMarkdown:
                'Trong hai câu thơ: *"Mặt trời của bắp thì nằm trên đồi / Mặt trời của mẹ, em nằm trên lưng"* (Nguyễn Khoa Điềm), hình ảnh **"Mặt trời của mẹ"** sử dụng biện pháp tu từ nào?',
              optionA: "So sánh",
              optionB: "Ẩn dụ",
              optionC: "Hoán dụ",
              optionD: "Nói quá",
              correctOption: "B",
              explanationMarkdown:
                '**Đáp án B (Ẩn dụ)**: "Mặt trời của mẹ" là hình ảnh ẩn dụ chỉ em bé Cu Tai — nguồn sáng, niềm tin và hạnh phúc sưởi ấm cuộc đời người mẹ Tà-ôi.',
            },
            {
              order: 2,
              contentMarkdown:
                "Phương thức biểu đạt chính của văn bản **Tuyên ngôn Độc lập** (Hồ Chí Minh) là gì?",
              optionA: "Tự sự",
              optionB: "Biểu cảm",
              optionC: "Nghị luận",
              optionD: "Thuyết minh",
              correctOption: "C",
              explanationMarkdown:
                "**Đáp án C (Nghị luận)**: Tác phẩm là bản văn chính luận mẫu mực với hệ thống luận điểm chặt chẽ, lí lẽ sắc bén và dẫn chứng lịch sử thuyết phục.",
            },
            {
              order: 3,
              contentMarkdown:
                'Trong câu thơ: *"Áo nâu liền với áo xanh / Nông thôn cùng với thị thành đứng lên"* (Tố Hữu), biện pháp tu từ nổi bật ở cụm từ **"áo nâu"**, **"áo xanh"** là gì?',
              optionA: "Hoán dụ (lấy dấu hiệu của sự vật để gọi sự vật)",
              optionB: "Nhân hóa",
              optionC: "Điệp cấu trúc",
              optionD: "Nói giảm nói tránh",
              correctOption: "A",
              explanationMarkdown:
                '**Đáp án A (Hoán dụ)**: "Áo nâu" chỉ người nông dân, "áo xanh" chỉ người công nhân — lấy trang phục đặc trưng để chỉ tầng lớp nhân dân.',
            },
            {
              order: 4,
              contentMarkdown:
                "Phong cách ngôn ngữ nào thường được sử dụng trong các tác phẩm thơ, truyện ngắn, tiểu thuyết?",
              optionA: "Phong cách ngôn ngữ báo chí",
              optionB: "Phong cách ngôn ngữ khoa học",
              optionC: "Phong cách ngôn ngữ nghệ thuật",
              optionD: "Phong cách ngôn ngữ sinh hoạt",
              correctOption: "C",
              explanationMarkdown:
                "**Đáp án C (Phong cách ngôn ngữ nghệ thuật)**: Đặc trưng bởi tính hình tượng, tính truyền cảm và tính cá thể hóa.",
            },
            {
              order: 5,
              contentMarkdown: "Tác giả của truyện ngắn **Chí Phèo** là ai?",
              optionA: "Ngô Tất Tố",
              optionB: "Nam Cao",
              optionC: "Vũ Trọng Phụng",
              optionD: "Thạch Lam",
              correctOption: "B",
              explanationMarkdown:
                '**Đáp án B (Nam Cao)**: "Chí Phèo" là kiệt tác hiện thực phê phán xuất sắc của nhà văn Nam Cao, viết năm 1941.',
            },
          ],
        },
      },
      include: { questions: true },
    });

    const sampleAnswers: Record<string, string> = {};
    quiz1.questions.forEach((q, idx) => {
      sampleAnswers[q.id] = idx === 2 ? "B" : q.correctOption;
    });
    const now = new Date();
    await prisma.quizAttempt.create({
      data: {
        userId: student1.id,
        quizId: quiz1.id,
        status: "SUBMITTED",
        answersJson: JSON.stringify(sampleAnswers),
        score: 8.0,
        correctCount: 4,
        totalQuestions: 5,
        durationSeconds: 245,
        startedAt: new Date(now.getTime() - 245 * 1000),
        submittedAt: now,
      },
    });

    await prisma.announcement.createMany({
      data: [
        {
          title: "Khai giảng lớp Ngữ văn 12 — Ôn thi THPT đợt 2",
          content:
            "Nhận tối đa 15 học sinh/lớp để đảm bảo chấm chữa từng bài viết chi tiết. Học trực tiếp kết hợp tài liệu & bài tập online trên hệ thống.",
          scheduleTag: "Thứ 3 & Thứ 5 | 19:30 – 21:00",
          isPublic: true,
          isPinned: true,
        },
        {
          title: "Lịch lớp Ngữ văn 9 — Luyện thi vào lớp 10",
          content:
            "Tập trung rèn kỹ năng đọc hiểu, viết đoạn văn nghị luận xã hội 200 chữ và phân tích tác phẩm văn học trọng tâm.",
          scheduleTag: "Thứ 4 & Thứ 7 | 18:00 – 19:30",
          isPublic: true,
          isPinned: false,
        },
      ],
    });

    await prisma.consultationRequest.create({
      data: {
        name: "Phụ huynh em Nguyễn Gia Huy",
        phone: "0912345678",
        grade: "Lớp 12",
        note: "Muốn đăng ký học thử 1 buổi lớp Văn 12 tối thứ 3, thứ 5.",
        status: "NEW",
      },
    });

    console.log("Đã tạo xong dữ liệu mẫu cho Lớp Ngữ Văn!");
  } else {
    console.log("Dữ liệu khóa học đã tồn tại, đã đồng bộ tài khoản.");
  }

  // Đảm bảo có sẵn 1 đề mẫu Đọc hiểu & Tự luận Ngữ văn
  const essayQuizExists = await prisma.quiz.findFirst({
    where: { examType: "ESSAY" },
  });
  if (!essayQuizExists) {
    const firstCourse = await prisma.course.findFirst({ orderBy: { order: "asc" } });
    await prisma.quiz.create({
      data: {
        courseId: firstCourse?.id ?? null,
        title: "Đề luyện tập Đọc hiểu & Viết đoạn văn Nghị luận (Đề số 01)",
        description:
          "Đọc kỹ ngữ liệu thơ bên dưới và trả lời các câu hỏi Đọc hiểu + viết đoạn văn nghị luận khoảng 200 chữ. Học sinh có thể gõ trực tiếp hoặc chụp ảnh giấy viết tay nộp bài.",
        examType: "ESSAY",
        durationMinutes: 45,
        maxAttempts: 3,
        passageMarkdown: `**Đọc đoạn trích sau và thực hiện các yêu cầu bên dưới:**

> *“Khi ta lớn lên Đất Nước đã có rồi*
> *Đất Nước có trong những cái “ngày xửa ngày xưa...” mẹ thường hay kể*
> *Đất Nước bắt đầu với miếng trầu bây giờ bà ăn*
> *Đất Nước lớn lên khi dân mình biết trồng tre mà đánh giặc*
> *Tóc mẹ thì bới sau đầu*
> *Cha mẹ thương nhau bằng gừng cay muối mặn...”*
>
> — Trích *Đất Nước* (Trường ca *Mặt đường khát vọng*), **Nguyễn Khoa Điềm**`,
        questions: {
          create: [
            {
              order: 1,
              questionType: "ESSAY",
              maxScore: 1,
              contentMarkdown:
                "Xác định **thể thơ** và **phương thức biểu đạt chính** của đoạn trích trên.",
              explanationMarkdown:
                "- **Thể thơ**: Tự do (0.5đ).\n- **Phương thức biểu đạt chính**: Biểu cảm (0.5đ).",
            },
            {
              order: 2,
              questionType: "ESSAY",
              maxScore: 2,
              contentMarkdown:
                "Trong đoạn trích, tác giả đã cảm nhận **Đất Nước** gắn liền với những hình ảnh gần gũi, bình dị nào?",
              explanationMarkdown:
                "Đất Nước hiện lên qua: câu chuyện cổ tích “ngày xửa ngày xưa” mẹ kể, miếng trầu bà ăn, truyền thống trồng tre đánh giặc, tục bới tóc sau đầu của mẹ, tình nghĩa “gừng cay muối mặn” của cha mẹ.",
            },
            {
              order: 3,
              questionType: "ESSAY",
              maxScore: 2,
              contentMarkdown:
                "Phân tích ngắn gọn hiệu quả nghệ thuật của việc sử dụng **chất liệu văn hóa dân gian** (*ngày xửa ngày xưa, miếng trầu, trồng tre đánh giặc, gừng cay muối mặn*) trong đoạn thơ.",
              explanationMarkdown:
                "- Tạo giọng điệu thủ thỉ, tâm tình, đậm đà bản sắc dân tộc.\n- Gợi chiều sâu văn hóa, lịch sử lâu đời và khẳng định Đất Nước gần gũi trong chính đời sống hằng ngày của nhân dân.",
            },
            {
              order: 4,
              questionType: "ESSAY",
              maxScore: 5,
              contentMarkdown:
                "Từ cảm hứng của đoạn trích, hãy viết một **đoạn văn nghị luận (khoảng 200 chữ)** trình bày suy nghĩ của anh/chị về *trách nhiệm của thế hệ trẻ trong việc giữ gìn bản sắc văn hóa dân tộc hôm nay*.",
              explanationMarkdown:
                "- Đảm bảo hình thức đoạn văn khoảng 200 chữ, lập luận chặt chẽ.\n- Giải thích ngắn gọn bản sắc văn hóa dân tộc.\n- Nêu biểu hiện trách nhiệm của người trẻ (trân trọng cội nguồn, lan tỏa giá trị truyền thống trong thời đại số, hội nhập nhưng không hòa tan) kèm dẫn chứng thực tế.",
            },
          ],
        },
      },
    });
    console.log("Đã tạo thêm đề mẫu Đọc hiểu & Tự luận Ngữ văn!");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
