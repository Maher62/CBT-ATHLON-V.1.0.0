import { Module } from "@nestjs/common";
import { QuestionBankController } from "./question-bank.controller";
import { QuestionBankService } from "./question-bank.service";
import { QuestionController } from "./question.controller";
import { ExamPackageController } from "./exam-package.controller";

@Module({
  controllers: [QuestionBankController, QuestionController, ExamPackageController],
  providers: [QuestionBankService],
  exports: [QuestionBankService],
})
export class QuestionBankModule {}
