import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const PERMISSIONS: Array<{ code: string; name: string }> = [
  { code: "foundation.manage", name: "Kelola yayasan" },
  { code: "campus.manage", name: "Kelola kampus" },
  { code: "user.manage", name: "Kelola pengguna" },
  { code: "master.manage", name: "Kelola master data" },
  { code: "question.manage", name: "Kelola bank soal" },
  { code: "exam.manage", name: "Kelola paket & jadwal ujian" },
  { code: "grading.manage", name: "Kelola penilaian" },
  { code: "report.view", name: "Lihat laporan" },
  { code: "proctor.manage", name: "Kelola pengawasan" },
  { code: "audit.view", name: "Lihat audit log" },
  { code: "settings.manage", name: "Kelola pengaturan" },
];

const ROLES: Array<{ code: string; name: string; permissions: string[] }> = [
  {
    code: "SUPER_ADMIN",
    name: "Super Admin",
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: "ADMIN_FOUNDATION",
    name: "Admin Yayasan",
    permissions: [
      "campus.manage",
      "user.manage",
      "master.manage",
      "report.view",
      "audit.view",
      "settings.manage",
    ],
  },
  {
    code: "ADMIN_CAMPUS",
    name: "Admin Kampus",
    permissions: [
      "user.manage",
      "master.manage",
      "question.manage",
      "exam.manage",
      "grading.manage",
      "report.view",
      "audit.view",
      "settings.manage",
    ],
  },
  {
    code: "TEACHER",
    name: "Guru",
    permissions: ["question.manage", "exam.manage", "grading.manage", "report.view"],
  },
  {
    code: "HOMEROOM",
    name: "Wali Kelas",
    permissions: ["report.view", "grading.manage"],
  },
  {
    code: "PROCTOR",
    name: "Pengawas",
    permissions: ["proctor.manage", "report.view"],
  },
  {
    code: "STUDENT",
    name: "Siswa",
    permissions: [],
  },
  {
    code: "PARENT",
    name: "Orang Tua",
    permissions: ["report.view"],
  },
];

async function main() {
  console.log("Seeding…");

  const foundation = await prisma.foundation.upsert({
    where: { slug: "demo" },
    update: {},
    create: {
      name: "Yayasan Demo",
      slug: "demo",
      settings: { locale: "id-ID", timezone: "Asia/Jakarta" },
    },
  });

  const campus = await prisma.campus.upsert({
    where: { foundationId_code: { foundationId: foundation.id, code: "K01" } },
    update: {},
    create: {
      foundationId: foundation.id,
      code: "K01",
      name: "Kampus Utama",
      address: "Jl. Pendidikan No. 1",
      timezone: "Asia/Jakarta",
    },
  });

  // Permissions
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: { name: p.name },
      create: p,
    });
  }
  const allPermissions = await prisma.permission.findMany();
  const permissionByCode = new Map(allPermissions.map((p) => [p.code, p.id]));

  // Roles + role permissions
  const roleByCode = new Map<string, string>();
  for (const role of ROLES) {
    const created = await prisma.role.upsert({
      where: { foundationId_code: { foundationId: foundation.id, code: role.code } },
      update: { name: role.name },
      create: {
        foundationId: foundation.id,
        code: role.code,
        name: role.name,
        isSystem: true,
      },
    });
    roleByCode.set(role.code, created.id);

    for (const permCode of role.permissions) {
      const permissionId = permissionByCode.get(permCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: created.id, permissionId } },
        update: {},
        create: { roleId: created.id, permissionId },
      });
    }
  }

  // Users
  const passwordHash = bcrypt.hashSync("Admin123!", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@demo.local" },
    update: {},
    create: {
      foundationId: foundation.id,
      email: "admin@demo.local",
      username: "admin",
      fullName: "Administrator Demo",
      passwordHash,
    },
  });

  const teacherUser = await prisma.user.upsert({
    where: { email: "guru@demo.local" },
    update: {},
    create: {
      foundationId: foundation.id,
      email: "guru@demo.local",
      username: "guru",
      fullName: "Guru Demo",
      passwordHash,
    },
  });

  const studentUser = await prisma.user.upsert({
    where: { email: "siswa@demo.local" },
    update: {},
    create: {
      foundationId: foundation.id,
      email: "siswa@demo.local",
      username: "siswa",
      fullName: "Siswa Demo",
      passwordHash,
    },
  });

  const teacher = await prisma.teacher.upsert({
    where: { userId: teacherUser.id },
    update: {},
    create: {
      userId: teacherUser.id,
      campusId: campus.id,
      nip: "198001012005011001",
    },
  });

  const academicYear = await prisma.academicYear.upsert({
    where: { campusId_name: { campusId: campus.id, name: "2025/2026" } },
    update: {},
    create: {
      foundationId: foundation.id,
      campusId: campus.id,
      name: "2025/2026",
      startDate: new Date("2025-07-01"),
      endDate: new Date("2026-06-30"),
      isActive: true,
    },
  });

  await prisma.semester.upsert({
    where: { academicYearId_term: { academicYearId: academicYear.id, term: 1 } },
    update: {},
    create: { academicYearId: academicYear.id, name: "Ganjil", term: 1, isActive: true },
  });

  const kelas = await prisma.class.upsert({
    where: { campusId_name: { campusId: campus.id, name: "X-1" } },
    update: {},
    create: {
      campusId: campus.id,
      name: "X-1",
      level: 10,
      homeroomTeacherId: teacher.id,
    },
  });

  const subject = await prisma.subject.upsert({
    where: { campusId_code: { campusId: campus.id, code: "MTK" } },
    update: {},
    create: { campusId: campus.id, code: "MTK", name: "Matematika", category: "Wajib" },
  });

  await prisma.classSubject.upsert({
    where: {
      classId_subjectId_academicYearId: {
        classId: kelas.id,
        subjectId: subject.id,
        academicYearId: academicYear.id,
      },
    },
    update: {},
    create: {
      classId: kelas.id,
      subjectId: subject.id,
      teacherId: teacher.id,
      academicYearId: academicYear.id,
    },
  });

  const department = await prisma.department.upsert({
    where: { campusId_code: { campusId: campus.id, code: "IPA" } },
    update: {},
    create: {
      campusId: campus.id,
      code: "IPA",
      name: "Ilmu Pengetahuan Alam",
      description: "Jurusan IPA",
    },
  });

  await prisma.extracurricular.upsert({
    where: { campusId_name: { campusId: campus.id, name: "Pramuka" } },
    update: {},
    create: {
      campusId: campus.id,
      name: "Pramuka",
      coach: "Pembina Pramuka",
      description: "Kegiatan wajib kepramukaan",
    },
  });

  await prisma.student.upsert({
    where: { userId: studentUser.id },
    update: {},
    create: {
      userId: studentUser.id,
      campusId: campus.id,
      fullName: "Siswa Demo",
      nis: "00123",
      nisn: "0051234567",
      classId: kelas.id,
      departmentId: department.id,
      gender: "MALE",
      birthDate: new Date("2009-01-15"),
    },
  });

  // Contoh siswa tanpa akun login (hasil impor data).
  await prisma.student.upsert({
    where: { campusId_nis: { campusId: campus.id, nis: "00124" } },
    update: {},
    create: {
      campusId: campus.id,
      fullName: "Budi Santoso",
      nis: "00124",
      nisn: "0051234568",
      classId: kelas.id,
      departmentId: department.id,
      gender: "MALE",
      birthDate: new Date("2009-03-02"),
      address: "Jl. Melati No. 5",
    },
  });

  // Memberships
  const memberships: Array<{
    userId: string;
    roleCode: string;
    campusId: string | null;
    scope: "FOUNDATION" | "CAMPUS";
  }> = [
    { userId: admin.id, roleCode: "SUPER_ADMIN", campusId: null, scope: "FOUNDATION" },
    { userId: teacherUser.id, roleCode: "TEACHER", campusId: campus.id, scope: "CAMPUS" },
    { userId: studentUser.id, roleCode: "STUDENT", campusId: campus.id, scope: "CAMPUS" },
  ];

  for (const m of memberships) {
    const roleId = roleByCode.get(m.roleCode)!;
    const existing = await prisma.membership.findFirst({
      where: { userId: m.userId, campusId: m.campusId, roleId },
    });
    if (!existing) {
      await prisma.membership.create({
        data: {
          userId: m.userId,
          foundationId: foundation.id,
          campusId: m.campusId,
          roleId,
          scope: m.scope,
        },
      });
    }
  }

  await prisma.subscription.upsert({
    where: { id: "demo-subscription" },
    update: {},
    create: {
      id: "demo-subscription",
      foundationId: foundation.id,
      plan: "free",
      status: "active",
      seats: 50,
    },
  });

  // Bank soal + contoh 5 tipe soal (hanya dibuat jika bank masih kosong).
  const bank = await prisma.questionBank.upsert({
    where: { campusId_code: { campusId: campus.id, code: "BANK-MTK" } },
    update: {},
    create: {
      campusId: campus.id,
      createdById: teacherUser.id,
      code: "BANK-MTK",
      title: "Bank Soal Matematika",
      subjectId: subject.id,
      scope: "CAMPUS",
    },
  });

  const existingQuestions = await prisma.question.count({ where: { bankId: bank.id } });
  if (existingQuestions === 0) {
    await prisma.question.create({
      data: {
        bankId: bank.id,
        type: "SINGLE_CHOICE",
        status: "PUBLISHED",
        stem: "Hasil dari 7 + 8 adalah…",
        explanation: "7 + 8 = 15",
        difficulty: 1,
        score: 1,
        options: {
          create: [
            { label: "A", content: "13", isCorrect: false, sortOrder: 0 },
            { label: "B", content: "14", isCorrect: false, sortOrder: 1 },
            { label: "C", content: "15", isCorrect: true, sortOrder: 2 },
            { label: "D", content: "16", isCorrect: false, sortOrder: 3 },
          ],
        },
      },
    });
    await prisma.question.create({
      data: {
        bankId: bank.id,
        type: "MULTI_CHOICE",
        status: "PUBLISHED",
        stem: "Manakah yang termasuk bilangan prima?",
        explanation: "2, 3, dan 5 adalah bilangan prima.",
        difficulty: 2,
        score: 2,
        options: {
          create: [
            { label: "A", content: "2", isCorrect: true, sortOrder: 0 },
            { label: "B", content: "3", isCorrect: true, sortOrder: 1 },
            { label: "C", content: "4", isCorrect: false, sortOrder: 2 },
            { label: "D", content: "5", isCorrect: true, sortOrder: 3 },
          ],
        },
      },
    });
    await prisma.question.create({
      data: {
        bankId: bank.id,
        type: "TRUE_FALSE",
        status: "PUBLISHED",
        stem: "Hasil dari 9 x 9 adalah 81.",
        explanation: "9 x 9 = 81, jadi pernyataan benar.",
        difficulty: 1,
        score: 1,
        options: {
          create: [
            { label: "B", content: "Benar", isCorrect: true, sortOrder: 0 },
            { label: "S", content: "Salah", isCorrect: false, sortOrder: 1 },
          ],
        },
      },
    });
    await prisma.question.create({
      data: {
        bankId: bank.id,
        type: "MATCHING",
        status: "PUBLISHED",
        stem: "Jodohkan operasi dengan hasilnya.",
        difficulty: 2,
        score: 4,
        matches: {
          create: [
            { leftText: "6 x 6", rightText: "36", sortOrder: 0 },
            { leftText: "8 x 8", rightText: "64", sortOrder: 1 },
            { leftText: "9 x 9", rightText: "81", sortOrder: 2 },
          ],
        },
      },
    });
    await prisma.question.create({
      data: {
        bankId: bank.id,
        type: "SHORT_ANSWER",
        status: "PUBLISHED",
        stem: "Akar kuadrat dari 144 adalah…",
        explanation: "12 x 12 = 144.",
        difficulty: 2,
        score: 1,
        metadata: { answers: ["12", "dua belas"] },
      },
    });
    await prisma.question.create({
      data: {
        bankId: bank.id,
        type: "ESSAY",
        status: "DRAFT",
        stem: "Jelaskan langkah menyelesaikan persamaan linear 2x + 4 = 10.",
        explanation: "Kurangi 4, lalu bagi 2 sehingga x = 3.",
        difficulty: 3,
        score: 10,
      },
    });
  }

  const existingPackage = await prisma.examPackage.findFirst({
    where: { campusId: campus.id, name: "Ulangan Harian Matematika" },
  });
  if (!existingPackage) {
    const questions = await prisma.question.findMany({
      where: { bankId: bank.id, status: "PUBLISHED" },
      orderBy: { createdAt: "asc" },
    });
    await prisma.examPackage.create({
      data: {
        campusId: campus.id,
        bankId: bank.id,
        createdById: teacherUser.id,
        name: "Ulangan Harian Matematika",
        description: "Paket contoh berisi soal objektif dari bank soal Matematika.",
        durationMinutes: 60,
        minDurationMinutes: 10,
        shuffleQuestions: true,
        shuffleOptions: true,
        showResult: true,
        passingScore: 70,
        maxAttempts: 1,
        status: "READY",
        packageQuestions: {
          create: questions.map((question, index) => ({
            questionId: question.id,
            sortOrder: index,
            score: question.score,
          })),
        },
      },
    });
  }

  console.log("Seed selesai.");
  console.log("Login admin : admin@demo.local / Admin123!");
  console.log("Login guru  : guru@demo.local / Admin123!");
  console.log("Login siswa : siswa@demo.local / Admin123!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
