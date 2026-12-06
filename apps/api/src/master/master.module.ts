import { Module } from "@nestjs/common";
import { AcademicYearController } from "./academic-year.controller";
import { ClassController } from "./class.controller";
import { DepartmentController } from "./department.controller";
import { ExtracurricularController } from "./extracurricular.controller";
import { MasterController } from "./master.controller";
import { StudentController } from "./student.controller";
import { SubjectController } from "./subject.controller";
import { TeacherController } from "./teacher.controller";

@Module({
  controllers: [
    MasterController,
    AcademicYearController,
    DepartmentController,
    SubjectController,
    ClassController,
    TeacherController,
    StudentController,
    ExtracurricularController,
  ],
})
export class MasterModule {}
