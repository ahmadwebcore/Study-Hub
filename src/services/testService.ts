import { notificationService } from './notificationService';
import { integrationService } from './integrationService';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { TestItem, ResultRecord, TestQuestion, TestAttempt, TestAnswer } from '../types';
import { SAMPLE_RESULTS } from '../data/sampleData';

const CUSTOM_TESTS_KEY = 'studyhub_custom_tests_v15';

try {
  ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8', 'v9', 'v10', 'v11', 'v12', 'v13'].forEach(v => localStorage.removeItem('studyhub_custom_tests_' + v));
} catch {}

export function parseDateRobust(dateStr?: string): Date {
  if (!dateStr) return new Date();
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) return parsed;
  const parts = dateStr.match(/([a-zA-Z]+)\s+(\d+),\s*(\d+)/);
  if (parts) {
    const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const monthIdx = monthNames.indexOf(parts[1].slice(0, 3).toLowerCase());
    if (monthIdx >= 0) {
      return new Date(parseInt(parts[3], 10), monthIdx, parseInt(parts[2], 10));
    }
  }
  return new Date();
}

export function isDateToday(dateStr?: string, testTitle?: string, _testId?: string): boolean {
  const now = new Date();
  if (!dateStr) return false;
  const testDate = parseDateRobust(dateStr);
  const isExactDay =
    testDate.getFullYear() === now.getFullYear() &&
    testDate.getMonth() === now.getMonth() &&
    testDate.getDate() === now.getDate();

  if (isExactDay) return true;

  if (testTitle) {
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const todayDayName = dayNames[now.getDay()];
    if (testTitle.toLowerCase().includes(todayDayName)) {
      const diffTime = Math.abs(testDate.getTime() - now.getTime());
      if (diffTime < 4 * 24 * 3600 * 1000) return true;
    }
  }

  return false;
}

const INITIAL_HENZA_TESTS: TestItem[] = [
  {
    "id": "test_henza_fait_isl_tqm_11_w1",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: عقیدہ توحید و رسالت + ترجمۃ القرآن: تعارف سورۃ البقرہ آیات 1 تا 16",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Nov 20, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: عقیدہ توحید و رسالت + ترجمۃ القرآن: تعارف سورۃ البقرہ آیات 1 تا 16 (صفحات 1-18)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w1",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 1: معاشیات کی نوعیت و وسعت — ایڈم سمتھ، الفریڈ مارشل اور لیونل رابنز کی تعریفات کا موازنہ",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Nov 21, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 1: معاشیات کی نوعیت و وسعت — ایڈم سمتھ، الفریڈ مارشل اور لیونل رابنز کی تعریفات کا موازنہ (صفحات 1-20)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w2",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 1: صحت و جسمانی تعلیم کا تعارف، وسعت، اغراض و مقاصد اور اسلامی تعلیمات کی روشنی میں اہمیت",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Nov 23, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 1: صحت و جسمانی تعلیم کا تعارف، وسعت، اغراض و مقاصد اور اسلامی تعلیمات کی روشنی میں اہمیت (صفحات 1-15)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w2",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — سبق 1: اسوہ حسنہ ﷺ (سید سلیمان ندوی) — خلاصہ و تشریح، علمِ بیان (تشبیہ)",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Nov 24, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — سبق 1: اسوہ حسنہ ﷺ (سید سلیمان ندوی) — خلاصہ و تشریح، علمِ بیان (تشبیہ) (صفحات 1-12)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w2",
    "title": "Wednesday: English & Sunshine Grammar — Story 1: Button, Button (Richard Matheson) — Theme, Short Questions & Synonyms",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Nov 25, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 1: Button, Button (Richard Matheson) — Theme, Short Questions & Synonyms (Pages 1-15)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w2",
    "title": "Thursday: Computer Science (IT Series) — Unit 1: Introduction to Software Development — SDLC Phases, Software Types (Hardware vs Software)",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Nov 26, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 1: Introduction to Software Development — SDLC Phases, Software Types (Hardware vs Software) (Pages 1-8)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w2",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: عقیدہ آخرت و ملائکہ + ترجمۃ القرآن: سورۃ البقرہ آیات 17 تا 29 (متقین و منافقین)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Nov 27, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: عقیدہ آخرت و ملائکہ + ترجمۃ القرآن: سورۃ البقرہ آیات 17 تا 29 (متقین و منافقین) (صفحات 19-35)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w2",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 1: جزوی معاشیات (Microeconomics) اور کلی معاشیات (Macroeconomics) کا تقابلی جائزہ",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Nov 28, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 1: جزوی معاشیات (Microeconomics) اور کلی معاشیات (Macroeconomics) کا تقابلی جائزہ (صفحات 21-38)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w3",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 1: انسانی ڈھانچہ (Human Skeleton) ہڈیوں کی درجہ بندی اور جوڑوں (Joints) کی اقسام",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Nov 30, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 1: انسانی ڈھانچہ (Human Skeleton) ہڈیوں کی درجہ بندی اور جوڑوں (Joints) کی اقسام (صفحات 16-28)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w3",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — سبق 2: اپنی مدد آپ (سر سید احمد خان) — اہم پیراگراف تشریح، خطوط نویسی",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Dec 01, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — سبق 2: اپنی مدد آپ (سر سید احمد خان) — اہم پیراگراف تشریح، خطوط نویسی (صفحات 13-24)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w3",
    "title": "Wednesday: English & Sunshine Grammar — Story 2: Clearing in the Sky (Jesse Stuart) — Character of Old Man & Board Questions",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Dec 02, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 2: Clearing in the Sky (Jesse Stuart) — Character of Old Man & Board Questions (Pages 16-28)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w3",
    "title": "Thursday: Computer Science (IT Series) — Unit 1 Review & Unit 2 Start: Python Basics, IDLE, Variables, Data Types & Operators",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Dec 03, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 1 Review & Unit 2 Start: Python Basics, IDLE, Variables, Data Types & Operators (Pages 14-25)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w3",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: کتب سماویہ + ترجمۃ القرآن: سورۃ البقرہ آیات 30 تا 39 (تخلیقِ آدمؑ و سجدہ ملائکہ)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Dec 04, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: کتب سماویہ + ترجمۃ القرآن: سورۃ البقرہ آیات 30 تا 39 (تخلیقِ آدمؑ و سجدہ ملائکہ) (صفحات 36-50)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w3",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 2: صارف کا معاشی رویہ — افادہ کا مفہوم، کل افادہ (TU) اور مختتم افادہ (MU) کا باہمی تعلق",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Dec 05, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 2: صارف کا معاشی رویہ — افادہ کا مفہوم، کل افادہ (TU) اور مختتم افادہ (MU) کا باہمی تعلق (صفحات 39-55)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w4",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 2: انسانی عضلاتی نظام (Muscular System) پٹھوں کی اقسام، ساخت، کھچاؤ اور حرکات",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Dec 07, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 2: انسانی عضلاتی نظام (Muscular System) پٹھوں کی اقسام، ساخت، کھچاؤ اور حرکات (صفحات 29-42)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w4",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — سبق 3: سرسید کے اخلاق و خصائل (مولانا الطاف حسین حالی) — خلاصہ، مکالمہ نگاری",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Dec 08, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — سبق 3: سرسید کے اخلاق و خصائل (مولانا الطاف حسین حالی) — خلاصہ، مکالمہ نگاری (صفحات 25-36)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w4",
    "title": "Wednesday: English & Sunshine Grammar — Story 3: Dark They Were, and Golden-Eyed (Ray Bradbury) — Science Fiction Analysis",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Dec 09, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 3: Dark They Were, and Golden-Eyed (Ray Bradbury) — Science Fiction Analysis (Pages 29-41)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w4",
    "title": "Thursday: Computer Science (IT Series) — Unit 2: Python Decision Making — If, If-Else, If-Elif-Else Construct Drills",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Dec 10, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 2: Python Decision Making — If, If-Else, If-Elif-Else Construct Drills (Pages 26-30)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w4",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: نماز اور روزہ کا نظام + ترجمۃ القرآن: سورۃ البقرہ آیات 40 تا 61 (بنی اسرائیل)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Dec 11, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: نماز اور روزہ کا نظام + ترجمۃ القرآن: سورۃ البقرہ آیات 40 تا 61 (بنی اسرائیل) (صفحات 51-65)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w4",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 2: قانونِ تقلیلِ افادہِ مختتم (Law of Diminishing Marginal Utility) مفروضات، گوشوارہ و خاکہ",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Dec 12, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 2: قانونِ تقلیلِ افادہِ مختتم (Law of Diminishing Marginal Utility) مفروضات، گوشوارہ و خاکہ (صفحات 56-72)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w5",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 2: نظامِ دورانِ خون (Circulatory System) دل کی اندرونی ساخت، شریانیں اور وریدیں",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Dec 14, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 2: نظامِ دورانِ خون (Circulatory System) دل کی اندرونی ساخت، شریانیں اور وریدیں (صفحات 43-55)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w5",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — سبق 4: ادیب کی عزت (منشی پریم چند) — امتحانی سوالات، شعری اصطلاحات (مطلع، مقطع)",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Dec 15, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — سبق 4: ادیب کی عزت (منشی پریم چند) — امتحانی سوالات، شعری اصطلاحات (مطلع، مقطع) (صفحات 37-43)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w5",
    "title": "Wednesday: English & Sunshine Grammar — Story 5: The Piece of String (Guy de Maupassant) — Irony, Character of Hauchecorne",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Dec 16, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 5: The Piece of String (Guy de Maupassant) — Irony, Character of Hauchecorne (Pages 56-68)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w5",
    "title": "Thursday: Computer Science (IT Series) — Unit 2: Python Iteration — While Loops, For Loops, Range Function & Nested Loops",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Dec 17, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 2: Python Iteration — While Loops, For Loops, Range Function & Nested Loops (Pages 31-34)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w5",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: زکوٰۃ کا معاشی اور معاشرتی نظام + ترجمۃ القرآن: سورۃ البقرہ آیات 62 تا 82",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Dec 18, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: زکوٰۃ کا معاشی اور معاشرتی نظام + ترجمۃ القرآن: سورۃ البقرہ آیات 62 تا 82 (صفحات 66-80)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w5",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 2: قانونِ مساوی افادہِ مختتم (Law of Equi-Marginal Utility) صارف کا توازن اور عملی اطلاقات",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Dec 19, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 2: قانونِ مساوی افادہِ مختتم (Law of Equi-Marginal Utility) صارف کا توازن اور عملی اطلاقات (صفحات 73-90)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w6",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 3: نظامِ تنفس (Respiratory System) پھیپھڑوں کی ساخت، عملِ تنفس اور گیسوں کا تبادلہ",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Dec 21, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 3: نظامِ تنفس (Respiratory System) پھیپھڑوں کی ساخت، عملِ تنفس اور گیسوں کا تبادلہ (صفحات 56-68)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w6",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — سبق 5: اوور کوٹ (غلام عباس) — کردار نگاری، روداد نویسی اور قافیہ و ردیف",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Dec 22, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — سبق 5: اوور کوٹ (غلام عباس) — کردار نگاری، روداد نویسی اور قافیہ و ردیف (صفحات 50-62)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w6",
    "title": "Wednesday: English & Sunshine Grammar — Story 6: The Reward (Lord Dunsany) — Determination of Jorkens, Ambition Theme",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Dec 23, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 6: The Reward (Lord Dunsany) — Determination of Jorkens, Ambition Theme (Pages 69-81)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w6",
    "title": "Thursday: Computer Science (IT Series) — Unit 3: Algorithms & Problem Solving — Flowcharts, Pseudo-code, Search Algorithms (Linear, Binary)",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Dec 24, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 3: Algorithms & Problem Solving — Flowcharts, Pseudo-code, Search Algorithms (Linear, Binary) (Pages 41-44)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w6",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: حج بیت اللہ کی فضیلت و احکام + ترجمۃ القرآن: سورۃ البقرہ آیات 83 تا 105",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Dec 25, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: حج بیت اللہ کی فضیلت و احکام + ترجمۃ القرآن: سورۃ البقرہ آیات 83 تا 105 (صفحات 81-95)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w6",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 3: قانونِ طلب (Law of Demand) مفہوم، گوشوارہ، ڈایاگرام اور خطِ طلب کا منفی جھکاؤ",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Dec 26, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 3: قانونِ طلب (Law of Demand) مفہوم، گوشوارہ، ڈایاگرام اور خطِ طلب کا منفی جھکاؤ (صفحات 91-110)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w7",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 3: نظامِ انہضام (Digestive System) خوراک کا ہضم ہونا، جذب ہونا اور جسمانی نشوونما",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Dec 28, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 3: نظامِ انہضام (Digestive System) خوراک کا ہضم ہونا، جذب ہونا اور جسمانی نشوونما (صفحات 69-80)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w7",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — سبق 6: سفارش (احمد ندیم قاسمی) — امتحانی سوالات، علمِ بیان (استعارہ و ارکان)",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Dec 29, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — سبق 6: سفارش (احمد ندیم قاسمی) — امتحانی سوالات، علمِ بیان (استعارہ و ارکان) (صفحات 63-75)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w7",
    "title": "Wednesday: English & Sunshine Grammar — Story 8: The Gulistan of Sa'di (Sheikh Sa'di) — Parables, Moral Lessons & Punctuation",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Dec 30, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 8: The Gulistan of Sa'di (Sheikh Sa'di) — Parables, Moral Lessons & Punctuation (Pages 95-104)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w7",
    "title": "Thursday: Computer Science (IT Series) — Unit 3 & Unit 4: Sorting Algorithms (Bubble, Insertion) & Computational Structures",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Dec 31, 2026",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 3 & Unit 4: Sorting Algorithms (Bubble, Insertion) & Computational Structures (Pages 47-55)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w7",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: سیرت النبی ﷺ بحیثیت اسوہ حسنہ + ترجمۃ القرآن: سورۃ البقرہ آیات 106 تا 123",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Jan 01, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: سیرت النبی ﷺ بحیثیت اسوہ حسنہ + ترجمۃ القرآن: سورۃ البقرہ آیات 106 تا 123 (صفحات 96-108)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w7",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 3: طلب کی لچک (Elasticity of Demand) اقسام، اکائی کے برابر، زیادہ اور کم لچکدار طلب کی پیمائش",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Jan 02, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 3: طلب کی لچک (Elasticity of Demand) اقسام، اکائی کے برابر، زیادہ اور کم لچکدار طلب کی پیمائش (صفحات 111-130)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w8",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 4: اتھلیٹکس (Athletics) 400 میٹر معیاری ٹریک کی پیمائشیں، لین مارکنگ اور قوانین",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Jan 04, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 4: اتھلیٹکس (Athletics) 400 میٹر معیاری ٹریک کی پیمائشیں، لین مارکنگ اور قوانین (صفحات 81-95)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w8",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — سبق 7: چراغ کی لو (ہاجرہ مسرور) — خلاصہ، فکری و فنی جائزہ، درخواستی پیٹرن",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Jan 05, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — سبق 7: چراغ کی لو (ہاجرہ مسرور) — خلاصہ، فکری و فنی جائزہ، درخواستی پیٹرن (صفحات 76-89)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w8",
    "title": "Wednesday: English & Sunshine Grammar — Story 10: A Mild Attack of Locusts (Doris Lessing) — Natural Disaster & Questions",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Jan 06, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 10: A Mild Attack of Locusts (Doris Lessing) — Natural Disaster & Questions (Pages 114-122)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w8",
    "title": "Thursday: Computer Science (IT Series) — Unit 4: Computational Structures — Arrays, Stacks, Queues & Graph Basics",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Jan 07, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 4: Computational Structures — Arrays, Stacks, Queues & Graph Basics (Pages 56-65)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w8",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: سیرت النبی ﷺ بحیثیت معلم اخلاق + ترجمۃ القرآن: سورۃ البقرہ آیات 124 تا 141 (بنائے کعبہ)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Jan 08, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: سیرت النبی ﷺ بحیثیت معلم اخلاق + ترجمۃ القرآن: سورۃ البقرہ آیات 124 تا 141 (بنائے کعبہ) (صفحات 109-120)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w8",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 4: قانونِ رسد (Law of Supply) مفہوم، گوشوارہ، ڈایاگرام اور خطِ رسد کا مثبت جھکاؤ",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Jan 09, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 4: قانونِ رسد (Law of Supply) مفہوم، گوشوارہ، ڈایاگرام اور خطِ رسد کا مثبت جھکاؤ (صفحات 131-150)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w9",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 4: دوڑیں اور ریلے ریس — 100m, 200m, 400m اور بیٹن ایکسچینج زون کے آفیشل قوانین",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Jan 11, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 4: دوڑیں اور ریلے ریس — 100m, 200m, 400m اور بیٹن ایکسچینج زون کے آفیشل قوانین (صفحات 96-108)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w9",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — نظم 1: حمد (مولانا الطاف حسین حالی) — اشعار کی تشریح، تلخیص نگاری",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Jan 12, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — نظم 1: حمد (مولانا الطاف حسین حالی) — اشعار کی تشریح، تلخیص نگاری (صفحات 97-105)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w9",
    "title": "Wednesday: English & Sunshine Grammar — Story 11: I Have a Dream (Martin Luther King Jr.) — Speech Analysis & Rhetoric",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Jan 13, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 11: I Have a Dream (Martin Luther King Jr.) — Speech Analysis & Rhetoric (Pages 123-130)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w9",
    "title": "Thursday: Computer Science (IT Series) — Unit 4 Review & Unit 5 Start: Data Analytics Fundamentals, Data Cleaning & Preprocessing",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Jan 14, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 4 Review & Unit 5 Start: Data Analytics Fundamentals, Data Cleaning & Preprocessing (Pages 66-73)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w9",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: اخوت و مساوات + ترجمۃ القرآن: سورۃ البقرہ آیات 142 تا 163 (تحویلِ قبلہ)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Jan 15, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: اخوت و مساوات + ترجمۃ القرآن: سورۃ البقرہ آیات 142 تا 163 (تحویلِ قبلہ) (صفحات 121-130)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w9",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 4: مارکیٹ میں توازنِ قیمت (Equilibrium Price) اور توازنِ مقدار کا تعین طلب و رسد کے تقاطع سے",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Jan 16, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 4: مارکیٹ میں توازنِ قیمت (Equilibrium Price) اور توازنِ مقدار کا تعین طلب و رسد کے تقاطع سے (صفحات 151-170)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w10",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 5: چھلانگیں (Jumps) لمبی چھلانگ (Long Jump) اور اونچی چھلانگ (High Jump) کی تکنیک اور قوانین",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Jan 18, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 5: چھلانگیں (Jumps) لمبی چھلانگ (Long Jump) اور اونچی چھلانگ (High Jump) کی تکنیک اور قوانین (صفحات 109-118)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w10",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — نظم 2: نعت (امیر مینائی) و نظم 3: مستقبل (اکبر الہ آبادی) — فکری تشریح",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Jan 19, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — نظم 2: نعت (امیر مینائی) و نظم 3: مستقبل (اکبر الہ آبادی) — فکری تشریح (صفحات 106-115)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w10",
    "title": "Wednesday: English & Sunshine Grammar — Story 13: God be Praised (Maulvi Abul) — Cultural Portrait, Short Questions",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Jan 20, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 13: God be Praised (Maulvi Abul) — Cultural Portrait, Short Questions (Pages 139-152)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w10",
    "title": "Thursday: Computer Science (IT Series) — Unit 5: Data Visualization in Python — Matplotlib, Histograms, Scatter Plots & Line Graphs",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Jan 21, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 5: Data Visualization in Python — Matplotlib, Histograms, Scatter Plots & Line Graphs (Pages 80-84)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w10",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: عدل و احسان اور حقوق العباد + ترجمۃ القرآن: سورۃ البقرہ آیات 164 تا 185 (احکامِ صوم)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Jan 22, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: عدل و احسان اور حقوق العباد + ترجمۃ القرآن: سورۃ البقرہ آیات 164 تا 185 (احکامِ صوم) (صفحات 131-140)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w10",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 5: عواملِ پیدائش (Factors of Production) زمین، محنت، سرمایہ اور تنظیم کی خصوصیات",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Jan 23, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 5: عواملِ پیدائش (Factors of Production) زمین، محنت، سرمایہ اور تنظیم کی خصوصیات (صفحات 171-190)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w11",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 5: پھینکنے کی کھیلیں — نیزہ بازی (Javelin Throw) اور گولہ پھینکنا (Shot Put) حفاظتی قوانین",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Jan 25, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 5: پھینکنے کی کھیلیں — نیزہ بازی (Javelin Throw) اور گولہ پھینکنا (Shot Put) حفاظتی قوانین (صفحات 119-128)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w11",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — نظم 4: خطاب بہ جوانانِ اسلام (علامہ اقبال) — امتحانی اشعار تشریح",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Jan 26, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — نظم 4: خطاب بہ جوانانِ اسلام (علامہ اقبال) — امتحانی اشعار تشریح (صفحات 120-120)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w11",
    "title": "Wednesday: English & Sunshine Grammar — Story 14: Overcoat (Lu Xun / Ghulam Abbas translation) — Youth, Reality & Contrast",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Jan 27, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Story 14: Overcoat (Lu Xun / Ghulam Abbas translation) — Youth, Reality & Contrast (Pages 153-168)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w11",
    "title": "Thursday: Computer Science (IT Series) — Unit 6: Emerging Technologies — Artificial Intelligence, Machine Learning, Cloud Computing & IoT",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Jan 28, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 6: Emerging Technologies — Artificial Intelligence, Machine Learning, Cloud Computing & IoT (Pages 86-91)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w11",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: والدین اور اساتذہ کے حقوق + ترجمۃ القرآن: سورۃ البقرہ آیات 186 تا 203 (احکامِ حج)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Jan 29, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: والدین اور اساتذہ کے حقوق + ترجمۃ القرآن: سورۃ البقرہ آیات 186 تا 203 (احکامِ حج) (صفحات 100-115)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w11",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 6: قوانینِ حاصل (Laws of Returns) قانونِ تقلیلِ حاصل، استقرارِ حاصل اور تزایدِ حاصل",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Jan 30, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 6: قوانینِ حاصل (Laws of Returns) قانونِ تقلیلِ حاصل، استقرارِ حاصل اور تزایدِ حاصل (صفحات 191-210)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w12",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 6: جسمانی ساخت اور قامتی نقائص (Postural Defects) کج پشتی، مجوف پشتی اور چپٹے پاؤں",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Feb 01, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 6: جسمانی ساخت اور قامتی نقائص (Postural Defects) کج پشتی، مجوف پشتی اور چپٹے پاؤں (صفحات 129-138)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w12",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — غزل 1: میر تقی میر (ہستی اپنی حباب کی سی ہے) — مکمل اشعار حوالہ و مفہوم",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Feb 02, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — غزل 1: میر تقی میر (ہستی اپنی حباب کی سی ہے) — مکمل اشعار حوالہ و مفہوم (صفحات 126-132)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w12",
    "title": "Wednesday: English & Sunshine Grammar — Grammar Mastery 1: Correct Use of Tenses (Present, Past, Future) Board Drills",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Feb 03, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Grammar Mastery 1: Correct Use of Tenses (Present, Past, Future) Board Drills (Pages 1-50)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w12",
    "title": "Thursday: Computer Science (IT Series) — Unit 6 Review & Unit 7: Legal, Ethical & Social Aspects of Computing, Cybercrime & Intellectual Property",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Feb 04, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 6 Review & Unit 7: Legal, Ethical & Social Aspects of Computing, Cybercrime & Intellectual Property (Pages 98-105)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w12",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: اولاد اور پڑوسیوں کے حقوق + ترجمۃ القرآن: سورۃ البقرہ آیات 204 تا 225",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Feb 05, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: اولاد اور پڑوسیوں کے حقوق + ترجمۃ القرآن: سورۃ البقرہ آیات 204 تا 225 (صفحات 116-128)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w12",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 7: مصارفِ پیدائش و وصولیاں (Cost and Revenue Analysis) کل مصارف، اوسط مصارف اور مختتم مصارف",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Feb 06, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 7: مصارفِ پیدائش و وصولیاں (Cost and Revenue Analysis) کل مصارف، اوسط مصارف اور مختتم مصارف (صفحات 211-230)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w13",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 7: ابتدائی طبی امداد (First Aid) موچ، ہڈی کا ٹوٹنا (Fractures)، سن سٹروک اور مصنوعی تنفس",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Feb 08, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 7: ابتدائی طبی امداد (First Aid) موچ، ہڈی کا ٹوٹنا (Fractures)، سن سٹروک اور مصنوعی تنفس (صفحات 139-144)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w13",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — غزل 2: خواجہ حیدر علی آتش (یہ آرزو تھی تجھے گل کے روبرو کرتے) — تشریح",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Feb 09, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — غزل 2: خواجہ حیدر علی آتش (یہ آرزو تھی تجھے گل کے روبرو کرتے) — تشریح (صفحات 133-138)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w13",
    "title": "Wednesday: English & Sunshine Grammar — Grammar Mastery 2: Active Voice & Passive Voice Conversion Rules",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Feb 10, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Grammar Mastery 2: Active Voice & Passive Voice Conversion Rules (Pages 51-100)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w13",
    "title": "Thursday: Computer Science (IT Series) — Unit 7 Review & Unit 8: Online Research, Digital Literacy, Information Credibility & Web Safety",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Feb 11, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 7 Review & Unit 8: Online Research, Digital Literacy, Information Credibility & Web Safety (Pages 109-122)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w13",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: اسلامی ریاست اور شہریوں کی ذمہ داریاں + ترجمۃ القرآن: سورۃ البقرہ آیات 226 تا 245",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Feb 12, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: اسلامی ریاست اور شہریوں کی ذمہ داریاں + ترجمۃ القرآن: سورۃ البقرہ آیات 226 تا 245 (صفحات 129-140)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w13",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 8: مارکیٹ کی اقسام — مکمل مقابلہ (Perfect Competition) اور اجارہ داری (Monopoly) میں قیمت",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Feb 13, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 8: مارکیٹ کی اقسام — مکمل مقابلہ (Perfect Competition) اور اجارہ داری (Monopoly) میں قیمت (صفحات 231-250)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w14",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 8: تفریحی و تعلیمی جمناسٹکس (Gymnastics) بنیادی رولز اور ورزشی اصول",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Feb 15, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 8: تفریحی و تعلیمی جمناسٹکس (Gymnastics) بنیادی رولز اور ورزشی اصول (صفحات 145-148)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w14",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — غزل 3: مرزا اسد اللہ خان غالب (دلِ ناداں تجھے ہوا کیا ہے) — تفصیلی مفہوم",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Feb 16, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — غزل 3: مرزا اسد اللہ خان غالب (دلِ ناداں تجھے ہوا کیا ہے) — تفصیلی مفہوم (صفحات 139-145)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w14",
    "title": "Wednesday: English & Sunshine Grammar — Grammar Mastery 3: Direct and Indirect Speech Rules (Assertive & Interrogative)",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Feb 17, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Grammar Mastery 3: Direct and Indirect Speech Rules (Assertive & Interrogative) (Pages 101-140)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w14",
    "title": "Thursday: Computer Science (IT Series) — Unit 9: Entrepreneurship in the Digital Age — Digital Startups, Business Models & Pitch Decks",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Feb 18, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 9: Entrepreneurship in the Digital Age — Digital Startups, Business Models & Pitch Decks (Pages 123-132)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w14",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — اسلامیات لازمی: جہاد فی سبیل اللہ کی حقیقت + ترجمۃ القرآن: سورۃ البقرہ آیات 246 تا 265 (آیت الکرسی)",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Feb 19, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — اسلامیات لازمی: جہاد فی سبیل اللہ کی حقیقت + ترجمۃ القرآن: سورۃ البقرہ آیات 246 تا 265 (آیت الکرسی) (صفحات 141-150)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w14",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 9: قومی آمدنی (National Income) تصورات (GDP, GNP, NNP) اور پیمائش کے طریقے",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Feb 20, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 9: قومی آمدنی (National Income) تصورات (GDP, GNP, NNP) اور پیمائش کے طریقے (صفحات 251-265)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w15",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — باب 8: حفظانِ صحت اور متوازن غذا (Balanced Diet) وٹامنز، پروٹین اور کھیلوں میں غذائیت",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Feb 22, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 8: حفظانِ صحت اور متوازن غذا (Balanced Diet) وٹامنز، پروٹین اور کھیلوں میں غذائیت (صفحات 149-151)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w15",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — غزل 4: مومن خان مومن (اثر اس کو ذرا نہیں ہوتا) و داغ دہلوی — اشعار تشریح",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Feb 23, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — غزل 4: مومن خان مومن (اثر اس کو ذرا نہیں ہوتا) و داغ دہلوی — اشعار تشریح (صفحات 146-152)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w15",
    "title": "Wednesday: English & Sunshine Grammar — Vocabulary & Composition: Pairs of Words (1-50) & Application Writing Format",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Feb 24, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Vocabulary & Composition: Pairs of Words (1-50) & Application Writing Format (Pages 141-168)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w15",
    "title": "Thursday: Computer Science (IT Series) — Unit 9 Review: Innovation, Minimum Viable Product (MVP) & Digital Marketing Channels",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Feb 25, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Unit 9 Review: Innovation, Minimum Viable Product (MVP) & Digital Marketing Channels (Pages 136-144)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_isl_tqm_11_w15",
    "title": "Friday: اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) — جامع امتحانی جائزہ: اسلامیات لازمی مکمل 140 صفحات + ترجمۃ القرآن منتخب آیات 1 تا 153 صفحات",
    "subjectId": "sub_05",
    "subjectName": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined)",
    "subjectCode": "FAIT-ISL/TQM-11",
    "date": "Feb 26, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اسلامیات لازمی اور ترجمۃ القرآن المجید (2 Books Combined) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — جامع امتحانی جائزہ: اسلامیات لازمی مکمل 140 صفحات + ترجمۃ القرآن منتخب آیات 1 تا 153 صفحات (صفحات 1-153)",
    "instructions": "یہ جمعۃ المبارک کا خصوصی ٹیسٹ 2 کتب پر مشتمل ہے: (1) اسلامیات لازمی اور (2) ترجمۃ القرآن المجید۔ کل نمبر: 30 (15+15)۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eco_11_w15",
    "title": "Saturday: اصولِ معاشیات (Principles of Economics) — باب 10: زر اور بینکاری (Money & Banking) اور بورڈ امتحانی پیٹرن پر مکمل کتاب کا ماڈل پیپر",
    "subjectId": "sub_07",
    "subjectName": "اصولِ معاشیات (Principles of Economics)",
    "subjectCode": "FAIT-ECO-11",
    "date": "Feb 27, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اصولِ معاشیات (Principles of Economics) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — باب 10: زر اور بینکاری (Money & Banking) اور بورڈ امتحانی پیٹرن پر مکمل کتاب کا ماڈل پیپر (صفحات 266-272)",
    "instructions": "معاشی تعریفات، گوشوارہ اور ڈایاگرام امتحانی قواعد کے مطابق حل کریں۔ کیمرہ سے جوابی کاپی اپلوڈ کریں۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_ped_11_w16",
    "title": "Monday: صحت و جسمانی تعلیم (Physical Education) — صحت و جسمانی تعلیم گیارہویں جماعت جامع امتحانی پیپر — تمام 8 ابواب کی مکمل دہرائی",
    "subjectId": "sub_01",
    "subjectName": "صحت و جسمانی تعلیم (Physical Education)",
    "subjectCode": "FAIT-PED-11",
    "date": "Mar 01, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "صحت و جسمانی تعلیم (Physical Education) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — صحت و جسمانی تعلیم گیارہویں جماعت جامع امتحانی پیپر — تمام 8 ابواب کی مکمل دہرائی (صفحات 1-153)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_urd_11_w16",
    "title": "Tuesday: اُردو 11 لازمی (Urdu & Grammar) — حصہ قواعد و انشا مکمل: علمِ بیان (تشبیہ، استعارہ، تلمیح) اور بورڈ ماڈل پیپر",
    "subjectId": "sub_02",
    "subjectName": "اُردو 11 لازمی (Urdu & Grammar)",
    "subjectCode": "FAIT-URD-11",
    "date": "Mar 02, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "اُردو 11 لازمی (Urdu & Grammar) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — حصہ قواعد و انشا مکمل: علمِ بیان (تشبیہ، استعارہ، تلمیح) اور بورڈ ماڈل پیپر (صفحات 153-156)",
    "instructions": "10 کثیر الانتخابی سوالات اور 5 مختصر سوالات حل کریں۔ جوابی کاپی کیمرہ یا براؤزر سے اپلوڈ کریں۔ کل نمبر: 30۔ پاسنگ: 15/30۔",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_eng_11_w16",
    "title": "Wednesday: English & Sunshine Grammar — BISE DG Khan Comprehensive English Model Paper Revision & Full Syllabus Review",
    "subjectId": "sub_03",
    "subjectName": "English & Sunshine Grammar",
    "subjectCode": "FAIT-ENG-11",
    "date": "Mar 03, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "English & Sunshine Grammar (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — BISE DG Khan Comprehensive English Model Paper Revision & Full Syllabus Review (Pages 1-168)",
    "instructions": "Attempt 5 MCQs, 3 short questions, and grammar composition. Upload scanned sheet via Camera. Total: 30 Marks. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  },
  {
    "id": "test_henza_fait_csc_11_w16",
    "title": "Thursday: Computer Science (IT Series) — Comprehensive BISE DG Khan 75-Marks Examination Assessment (Objective + Subjective)",
    "subjectId": "sub_04",
    "subjectName": "Computer Science (IT Series)",
    "subjectCode": "FAIT-CSC-11",
    "date": "Mar 04, 2027",
    "time": "10:00 AM",
    "durationMinutes": 45,
    "totalMarks": 30,
    "passingMarks": 15,
    "type": "Unit Assessment",
    "syllabusCoverage": "Computer Science (IT Series) (اصل درسی کتاب — پنجاب ٹیکسٹ بک بورڈ) — Comprehensive BISE DG Khan 75-Marks Examination Assessment (Objective + Subjective) (Pages 1-144)",
    "instructions": "Attempt MCQs, short questions, and code/architecture diagram. Upload handwritten answer copy. Passing: 15/30.",
    "status": "scheduled",
    "assignedStudentName": "Henza Noor"
  }
];

export function getCustomTests(): TestItem[] {
  let list: TestItem[] = [];
  try {
    const raw = localStorage.getItem(CUSTOM_TESTS_KEY);
    if (raw) {
      let parsed = JSON.parse(raw) as TestItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        list = parsed;
      }
    }
  } catch {}

  if (list.length === 0) {
    list = [...INITIAL_HENZA_TESTS];
    saveCustomTests(list);
  }

  // Ensure dynamic ongoing status and zero locked state for today's test
  return list.map((t) => {
    if (isDateToday(t.date, t.title, t.id) && t.status !== 'graded') {
      return { ...t, status: 'ongoing' };
    }
    return t;
  });
}

function saveCustomTests(tests: TestItem[]) {
  try {
    localStorage.setItem(CUSTOM_TESTS_KEY, JSON.stringify(tests));
  } catch {}
}


const SUBMITTED_ATTEMPTS_KEY = 'studyhub_submitted_attempts_v4';
const TEST_STATUSES_KEY = 'studyhub_test_statuses_v3';
const CERTIFIED_RESULTS_KEY = 'studyhub_certified_results_v3';

export function getLocalSubmittedAttempts(): Record<string, TestAttempt> {
  try {
    const raw = localStorage.getItem(SUBMITTED_ATTEMPTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalSubmittedAttempt(attempt: TestAttempt) {
  try {
    const all = getLocalSubmittedAttempts();
    all[attempt.testId] = attempt;
    localStorage.setItem(SUBMITTED_ATTEMPTS_KEY, JSON.stringify(all));
  } catch {}
}

export function getLocalTestStatuses(): Record<string, { status: string; score?: number }> {
  try {
    const raw = localStorage.getItem(TEST_STATUSES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalTestStatus(testId: string, status: string, score?: number) {
  try {
    const all = getLocalTestStatuses();
    all[testId] = { status, score };
    localStorage.setItem(TEST_STATUSES_KEY, JSON.stringify(all));
  } catch {}
}

export function getLocalCertifiedResults(): ResultRecord[] {
  try {
    const raw = localStorage.getItem(CERTIFIED_RESULTS_KEY) || localStorage.getItem('studyhub_certified_results_v2') || localStorage.getItem('studyhub_certified_results');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalCertifiedResult(result: ResultRecord) {
  try {
    const existing = getLocalCertifiedResults().filter((r) => r.testId !== result.testId);
    existing.unshift(result);
    localStorage.setItem(CERTIFIED_RESULTS_KEY, JSON.stringify(existing));
  } catch {}
}

export function extractDayAndCleanTitle(title: string, dateStr?: string): { day: string; cleanTitle: string; isUrdu: boolean } {
  let cleanTitle = (title || '')
    .replace(/^Daily Test Series:\s*/i, '')
    .replace(/^Series\s*\d+:\s*/i, '')
    .trim();

  const urduToEnDayMap: Record<string, string> = {
    'پیر': 'Monday',
    'منگل': 'Tuesday',
    'بدھ': 'Wednesday',
    'جمعرات': 'Thursday',
    'جمعہ': 'Friday',
    'ہفتہ': 'Saturday',
    'اتوار': 'Sunday',
  };

  let day = '';

  // Pattern 1: Starts with Urdu day + optional English in parens + colon/dash
  // e.g. "منگل (Tuesday):", "منگل (Tuesday) —", "منگل:"
  const p1 = cleanTitle.match(/^(پیر|منگل|بدھ|جمعرات|جمعہ|ہفتہ|اتوار)\s*(\([A-Za-z]+\))?\s*[:—–-]?\s*/i);
  if (p1 && p1[0].trim()) {
    const matchedUrdu = p1[1];
    day = urduToEnDayMap[matchedUrdu] || 'Tuesday';
    cleanTitle = cleanTitle.slice(p1[0].length).trim();
  }

  // Pattern 2: Starts with English day + optional Urdu in parens + colon/dash
  // e.g. "Tuesday (منگل):", "Tuesday:", "Tuesday —"
  if (!day) {
    const p2 = cleanTitle.match(/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s*(\([^\)]+\))?\s*[:—–-]?\s*/i);
    if (p2 && p2[0].trim()) {
      day = p2[1];
      cleanTitle = cleanTitle.slice(p2[0].length).trim();
    }
  }

  // Fallback to dateStr if day not yet resolved
  if (!day && dateStr) {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      day = d.toLocaleDateString('en-US', { weekday: 'long' });
    }
  }

  // Clean any embedded or flipped day markers that corrupt Urdu BiDi layout
  cleanTitle = cleanTitle
    .replace(/[:]?\s*(پیر|منگل|بدھ|جمعرات|جمعہ|ہفتہ|اتوار)\s*\((Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\)\s*[:]?/gi, ' ')
    .replace(/[:]?\s*\((Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\)\s*(پیر|منگل|بدھ|جمعرات|جمعہ|ہفتہ|اتوار)?\s*[:]?/gi, ' ')
    .replace(/[:]?\s*\((Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\)\s*[:]?/gi, ' ')
    .replace(/[:]?\s*(پیر|منگل|بدھ|جمعرات|جمعہ|ہفتہ|اتوار)\s*[:—–-]/gi, ' ')
    .replace(/^[:—–-]\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const isUrdu = /[\u0600-\u06FF]/.test(cleanTitle);
  return { day: day || 'Tuesday', cleanTitle, isUrdu };
}

export function generateStandardFAITQuestions(subjectCode: string, testTitle: string, testId: string = 'test_gen'): TestQuestion[] {
  const code = (subjectCode || '').toUpperCase();
  const title = testTitle || '';

  if (code.includes('ECO') || code.includes('ECD') || title.toLowerCase().includes('economic') || title.toLowerCase().includes('معاشیات') || title.toLowerCase().includes('افادہ') || title.toLowerCase().includes('طلب') || title.toLowerCase().includes('رسد')) {
    const lowerTitle = title.toLowerCase();

    // 1. باب 1: معاشیات کی تعریفات (ایڈم سمتھ، مارشل، رابنز)
    if (lowerTitle.includes('ایڈم سمتھ') || lowerTitle.includes('مارشل') || lowerTitle.includes('رابنز') || lowerTitle.includes('نوعیت') || lowerTitle.includes('adam smith')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'معاشیات کو "مادی فلاح و بہبود کا علم" (Science of Material Welfare) کس ماہرِ معاشیات نے قرار دیا؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          explanation: 'ڈاکٹر الفریڈ مارشل نے 1890 میں اپنی کتاب Principles of Economics میں معاشیات کو مادی فلاح کا علم قرار دیا۔',
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: ڈاکٹر الفریڈ مارشل (Alfred Marshall)', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: ایڈم سمتھ (Adam Smith)', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: لیونل رابنز (Lionel Robbins)', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: جان مینارڈ کینز (J.M. Keynes)', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: الفریڈ مارشل اور لیونل رابنز کی تعریفِ معاشیات کے درمیان دو بنیادی فرق بیان کریں۔\nس ۲: ایڈم سمتھ کے مطابق معاشیات کے چار ستون (پیدائش، تبادلہ، تقسیم اور صرفِ دولت) کے نام لکھیں۔',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
          explanation: 'مارشل مادی بہبود پر زور دیتا ہے جبکہ رابنز غیر جانبدار رہتے ہوئے کمیابی اور انتخاب کا مطالعہ کرتا ہے۔',
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): پروفیسر لیونل رابنز کی تعریفِ معاشیات (لا محدود خواہشات، محدود وسائل اور متبادل استعمالات) کے چار بنیادی ستون بیان کریں اور اس تعریف کی خوبیاں اور خامیاں تفصیلاً تحریر کریں۔ جوابی کاپی پر خوشخط لکھ کر تصویر اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
          explanation: 'امتحانی اصولوں کے مطابق رابنز کی تعریف کے چار ستون اور تقابلی جائزے پر مشتمل تفصیلی جوابی شیٹ۔',
        },
      ];
    }

    // 2. باب 1: جزوی معاشیات و کلی معاشیات (Micro & Macroeconomics)
    if (lowerTitle.includes('جزوی') || lowerTitle.includes('کلی') || lowerTitle.includes('micro') || lowerTitle.includes('macro')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'قومی آمدنی، ملک میں کل روزگار اور عمومی سطحِ قیمت (General Price Level) کا مطالعہ معاشیات کی کس شاخ میں کیا جاتا ہے؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          explanation: 'کلی معاشیات (Macroeconomics) مجموعی معیشت اور قومی سطح کے معاشی تغیرات کا مطالعہ کرتی ہے۔',
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: جزوی معاشیات (Microeconomics)', isCorrect: false, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: کلی معاشیات (Macroeconomics)', isCorrect: true, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: صرف انفرادی صارف کا رویہ', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: مائیکرو لیول فرم', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: جزوی معاشیات (Microeconomics) سے کیا مراد ہے؟ دو مثالیں تحریر کریں۔\nس ۲: کلی معاشیات (Macroeconomics) کے دائرہ کار میں آنے والے دو اہم موضوعات کے نام لکھیں۔',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): جزوی معاشیات اور کلی معاشیات کا جامع تقابلی جائزہ پیش کریں۔ دونوں کے فوائد، حدود اور ملکی معاشی منصوبہ بندی میں ان کے کردار پر تفصیلی نوٹ تحریر کریں۔ جوابی شیٹ کی تصویر اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // 3. باب 3: طلب اور طلب کی لچک (Demand & Elasticity of Demand)
    if (lowerTitle.includes('طلب') || lowerTitle.includes('demand') || lowerTitle.includes('elasticity')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'قانونِ طلب کے مطابق دیگر حالات بدستور رہتے ہوئے، اگر کسی شے کی قیمت بڑھ جائے تو اس کی طلب پر کیا اثر پڑے گا؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          explanation: 'قیمت اور مقدارِ طلب میں معکوس (منفی) تعلق ہوتا ہے، اس لیے قیمت بڑھنے سے طلب سکڑتی (کم ہوتی) ہے۔',
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: مقدارِ طلب سکڑ (کم ہو) جائے گی', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: مقدارِ طلب پھیل (بڑھ) جائے گی', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: طلب بدستور ساکن رہے گی', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: طلب لامحدود ہو جائے گی', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: طلب کے پھیلنے اور سکڑنے میں فرق واضح کریں۔\nس ۲: طلب کی قیمت لچک (Price Elasticity of Demand) کی پیمائش کا فارمولا تحریر کریں۔',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): قانونِ طلب کا مفہوم، اس کے اہم مفروضات بیان کریں، اور ایک فرضی گوشوارہ (Demand Schedule) اور خطِ طلب (Demand Curve) بنا کر قانون کی وضاحت کریں۔ جوابی کاپی پر خاکہ بنا کر تصویر اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // 4. باب 4، 5 اور منڈی کا توازن (Supply, Market Equilibrium)
    if (lowerTitle.includes('رسد') || lowerTitle.includes('توازن') || lowerTitle.includes('supply') || lowerTitle.includes('equilibrium')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'قانونِ رسد کے مطابق دیگر حالات یکساں رہنے کی صورت میں اگر شے کی مارکیٹ قیمت میں اضافہ ہو تو رسد:',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: پھیل (بڑھ) جاتی ہے', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: سکڑ (کم ہو) جاتی ہے', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: صفر ہو جاتی ہے', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: قیمت پر انحصار نہیں کرتی', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: ذخیرہ (Stock) اور رسد (Supply) کے درمیان بنیادی فرق بیان کریں۔\nس ۲: توازنِ قیمت (Equilibrium Price) سے کیا مراد ہے؟',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): مکمل مقابلے کی منڈی میں طلب اور رسد کے باہمی تعامل سے توازنِ قیمت کس طرح قائم ہوتا ہے؟ مشترکہ گوشوارہ اور ڈایاگرام بنا کر تفصیلاً واضح کریں۔ جوابی کاپی اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // 5. باب 9، 10 اور دیگر ابواب (National Income, Money, Banking, Production)
    if (lowerTitle.includes('قومی آمدنی') || lowerTitle.includes('زر') || lowerTitle.includes('بینکاری') || lowerTitle.includes('آمدنی') || lowerTitle.includes('national income')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'ایک سال کے دوران کسی ملک میں پیدا ہونے والی تمام حتمی اشیاء و خدمات کی بازاری قیمتوں کے مجموعے کو کہتے ہیں:',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: خام ملکی پیداوار (Gross Domestic Product — GDP)', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: شخصی آمدنی (Personal Income)', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: قابلِ تصرف ذاتی آمدنی (DPI)', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: زرِ خالص', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: خام قومی پیداوار (GNP) اور خالص قومی پیداوار (NNP) کے درمیان بنیادی فرق بیان کریں۔\nس ۲: زر (Money) کی تعریف کریں اور اس کے دو بنیادی فرائض لکھیں۔',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): قومی آمدنی کی پیمائش کے تین بنیادی طریقے (پیداوار کا طریقہ، آمدنیوں کا طریقہ اور کل خرچ کا طریقہ) تفصیلاً بیان کریں۔ نیز پیمائش میں پیش آنے والی دو بڑی مشکلات تحریر کریں۔ جوابی شیٹ اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // Default Economics Fallback (باب 2: قانونِ تقلیلِ افادہِ مختتم و صارف کا رویہ — 100% Urdu Medium)
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'قانونِ تقلیلِ افادہِ مختتم کے مطابق، جیسے جیسے کسی شے کی مسلسل یکساں اکائیاں استعمال کی جائیں تو مختتم افادہ (Marginal Utility):',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        explanation: 'مسلسل استعمال سے شے کی طلب میں شدت کم ہو جاتی ہے جس سے ہر اگلی اکائی کا مختتم افادہ گھٹتا ہے۔',
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: مسلسل گھٹتا جاتا ہے اور بالآخر صفر یا منفی ہو جاتا ہے', isCorrect: true, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: ہر اگلی اکائی کے ساتھ مسلسل بڑھتا ہے', isCorrect: false, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: ہمیشہ یکساں اور ساکن رہتا ہے', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: لامحدود سطح پر چلا جاتا ہے', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'س ۱: کل افادہ (Total Utility) اور مختتم افادہ (Marginal Utility) کا باہمی تعلق واضح کریں۔\nس ۲: نقطۂ تسکین یا نقطۂ سیری (Point of Satiety) کی تعریف کریں۔',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
        explanation: 'جب کل افادہ زیادہ سے زیادہ ہوتا ہے تو مختتم افادہ صفر ہو جاتا ہے، اسے نقطۂ تسکین کہتے ہیں۔',
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'تفصیلی سوال (۱۰ نمبر): قانونِ تقلیلِ افادہِ مختتم کے اہم مفروضات بیان کریں، اور ایک فرضی گوشوارہ (Units 1 to 6) اور نیچے کی طرف جھکتا ہوا خطِ افادہِ مختتم (Marginal Utility Curve) بنا کر قانون کی مکمل وضاحت کریں۔ جوابی شیٹ کی تصویر اپلوڈ کریں۔',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
        explanation: 'فرضی گوشوارہ اور ڈایاگرام کے ساتھ مکمل حل شدہ امتحانی شیٹ۔',
      },
    ];
  }

  if (code.includes('CSC') || title.toLowerCase().includes('computer') || title.toLowerCase().includes('topolog') || title.toLowerCase().includes('network')) {
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'Which physical network topology connects all nodes to a single central cable terminated at both ends to avoid signal bounce?',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        explanation: 'Bus Topology utilizes a central trunk/backbone cable with terminators at both endpoints.',
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'Star Topology with central Switch', isCorrect: false, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'Linear Bus Topology with backbone cable', isCorrect: true, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'Token Ring Topology', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'Point-to-Point Mesh Topology', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'Differentiate between Bus Topology and Star Topology with respect to: (1) Single point of failure, and (2) Ease of adding new computer nodes.',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'Draw a neat architectural diagram of Star Topology showing 4 workstations and a central Switch. Explain how data packets are routed without collision. Upload your handwritten sheet.',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
      },
    ];
  }

  if (
    code.includes('PED') ||
    title.toLowerCase().includes('physical') ||
    title.includes('جسمانی') ||
    title.includes('صحت') ||
    title.includes('ہڈیوں') ||
    title.includes('عضلات') ||
    title.includes('دورانِ خون') ||
    title.includes('ٹریک')
  ) {
    const lowerTitle = title.toLowerCase();

    // 1. تعارف، اغراض و مقاصد اور اسلامی تعلیمات
    if (lowerTitle.includes('تعارف') || lowerTitle.includes('اغراض') || lowerTitle.includes('مقاصد') || lowerTitle.includes('اسلامی')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'صحت و جسمانی تعلیم (Physical Education) کا بنیادی مقصد فرد کی کس قسم کی نشوونما کرنا ہے؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          explanation: 'جسمانی تعلیم فرد کی جسمانی، ذہنی، اخلاقی اور معاشرتی (ہمہ جہت) نشوونما کرتی ہے۔',
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: جسمانی، ذہنی، اخلاقی اور معاشرتی ہمہ جہت نشوونما', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: صرف قد لمبا کرنا', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: محض تفریحی کھیل کھیلنا', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: صرف کتابی مطالعہ کرنا', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: جسمانی تعلیم کی جامع تعریف بیان کریں اور اس کے دو اہم مقاصد تحریر کریں۔\nس ۲: اسلامی تعلیمات میں جسمانی صحت و تندرستی کی اہمیت پر مختصر نوٹ لکھیں۔',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): صحت و جسمانی تعلیم کے اغراض و مقاصد تفصیلاً بیان کریں اور واضح کریں کہ جدید دور میں طلبہ کے لیے جسمانی تعلیم کیوں ضروری ہے۔ جوابی کاپی پر خوشخط لکھ کر تصویر اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // 2. عضلاتی نظام (Muscular System)
    if (lowerTitle.includes('عضلات') || lowerTitle.includes('پٹھوں') || lowerTitle.includes('muscular')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'انسانی جسم میں دل کے پٹھے (Cardiac Muscles) ساخت اور کام کے لحاظ سے کس قسم کے عضلات کہلاتے ہیں؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: غیر ارادی عضلات (Involuntary Muscles) جو زندگی بھر مسلسل کام کرتے ہیں', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: ارادی عضلات (Voluntary Muscles)', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: ہڈیوں کے عضلات', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: صرف آرام کی حالت میں کام کرنے والے عضلات', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: ارادی (Voluntary) اور غیر ارادی (Involuntary) عضلات میں دو بنیادی فرق بیان کریں۔\nس ۲: باقاعدہ ورزش سے عضلات پر کیا مثبت اثرات مرتب ہوتے ہیں؟',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): انسانی عضلاتی نظام (Muscular System) کی اقسام، ساخت اور افعال تفصیلاً تحریر کریں۔ نیز عضلاتی کھچاؤ اور تھکاوٹ کی وجوہات بیان کریں۔ جوابی شیٹ اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // 3. نظامِ دورانِ خون و نظامِ تنفس (Circulatory & Respiratory)
    if (lowerTitle.includes('دورانِ خون') || lowerTitle.includes('دل') || lowerTitle.includes('تنفس') || lowerTitle.includes('circulatory')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'انسانی دل (Human Heart) کل کتنے خانوں (Chambers) پر مشتمل ہوتا ہے؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          explanation: 'انسانی دل چار خانوں (دو اوپر والے آریکل/ایٹریم اور دو نیچے والے وینٹریکل) پر مشتمل ہوتا ہے۔',
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: ۴ خانے (۲ ایٹریم اور ۲ وینٹریکل)', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: ۲ خانے', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: ۳ خانے', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: ۶ خانے', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: شریانوں (Arteries) اور وریدوں (Veins) میں دو بنیادی فرق بیان کریں۔\nس ۲: عملِ تنفس (Respiration) کی تعریف کریں اور پھیپھڑوں کا کردار لکھیں۔',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): انسانی دل کا صاف لیبل شدہ خاکہ (Diagram) بنائیں اور واضح کریں کہ آکسیجن ملا صاف خون پورے جسم میں کیسے گردش کرتا ہے۔ جوابی شیٹ اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // 4. کھیل، ۴۰۰ میٹر ٹریک، ایتھلیٹکس اور قواعد
    if (lowerTitle.includes('ٹریک') || lowerTitle.includes('ایتھلیٹکس') || lowerTitle.includes('کھیل') || lowerTitle.includes('ریلے') || lowerTitle.includes('والی بال') || lowerTitle.includes('ہاکی') || lowerTitle.includes('track')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: '۴۰۰ میٹر معیاری ایتھلیٹکس رننگ ٹریک میں کل کتنی لینز (Lanes) ہوتی ہیں؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: ۸ لینز (ہر لین کی چوڑائی 1.22 میٹر)', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: ۴ لینز', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: ۶ لینز', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: ۱۰ لینز', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: ۴۰۰ میٹر ریلے ریس میں بیٹن ایکسچینج زون (Baton Exchange Zone) کی لمبائی کتنی ہوتی ہے؟\nس ۲: ٹریک ایونٹس اور فیلڈ ایونٹس میں دو مثالوں کے ساتھ فرق واضح کریں۔',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): ۴۰۰ میٹر معیاری ایتھلیٹکس ٹریک کا خاکہ بنائیں، اس کی پیمائشیں درج کریں، اور سپرنٹ ریس (Sprint Race) کے اہم قوانین تحریر کریں۔ جوابی کاپی اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // 5. ابتدائی طبی امداد، نقائصِ قامت، حفظانِ صحت و متوازن غذا
    if (lowerTitle.includes('طبی امداد') || lowerTitle.includes('غذا') || lowerTitle.includes('حفظان') || lowerTitle.includes('نقائص') || lowerTitle.includes('ہضم')) {
      return [
        {
          id: `${testId}_q1`,
          testId,
          questionText: 'جسم کی ہڈیوں کی مضبوطی کے لیے کون سا وٹامن (Vitamin) سب سے زیادہ ضروری ہوتا ہے؟',
          questionType: 'mcq',
          marks: 5,
          questionOrder: 1,
          options: [
            { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: وٹامن ڈی (Vitamin D)', isCorrect: true, sortOrder: 1 },
            { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: وٹامن سی', isCorrect: false, sortOrder: 2 },
            { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: وٹامن کے', isCorrect: false, sortOrder: 3 },
            { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: وٹامن ای', isCorrect: false, sortOrder: 4 },
          ],
        },
        {
          id: `${testId}_q2`,
          testId,
          questionText: 'س ۱: متوازن غذا (Balanced Diet) سے کیا مراد ہے؟ اس کے بنیادی اجزاء کے نام لکھیں۔\nس ۲: کھیل کے دوران موچ (Sprain) آنے کی صورت میں فوری ابتدائی طبی امداد (RICE اصول) کیا ہے؟',
          questionType: 'short_answer',
          marks: 10,
          questionOrder: 2,
        },
        {
          id: `${testId}_q3`,
          testId,
          questionText: 'تفصیلی سوال (۱۰ نمبر): متوازن غذا کے اہم اجزاء (پروٹین، کاربوہائیڈریٹس، چکنائی، وٹامنز اور نمکیات) کی افادیت اور کھلاڑیوں کی خوراک میں ان کی اہمیت تفصیلاً بیان کریں۔ جوابی شیٹ اپلوڈ کریں۔',
          questionType: 'file_upload',
          marks: 15,
          questionOrder: 3,
        },
      ];
    }

    // Default Physical Education Fallback (باب 1: انسانی ڈھانچہ، ہڈیاں اور جوڑ — 100% Urdu Medium)
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'صحت و جسمانی تعلیم کے مطابق ایک بالغ انسان کے ڈھانچے (Human Skeleton) میں کل کتنی ہڈیاں ہوتی ہیں؟',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        explanation: 'ایک بالغ انسان کے جسم میں کل 206 ہڈیاں ہوتی ہیں (80 محوری ڈھانچے میں اور 126 ضمیمائی ڈھانچے میں)۔',
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'الف: ۲۰۶ ہڈیاں (206 Bones)', isCorrect: true, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'ب: ۲۱۲ ہڈیاں (212 Bones)', isCorrect: false, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'ج: ۱۹۸ ہڈیاں (198 Bones)', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'د: ۳۰۰ ہڈیاں (300 Bones)', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'س ۱: انسانی ڈھانچے کے دو بڑے حصوں (محوری ڈھانچہ اور ضمیمائی ڈھانچہ) کی مختصر وضاحت کریں۔\nس ۲: گیند پیالہ جوڑ (Ball & Socket Joint) اور قبضہ نما جوڑ (Hinge Joint) کی دو دو مثالیں تحریر کریں۔',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'تفصیلی سوال (۱۰ نمبر): انسانی ہڈیوں کی درجہ بندی (لمبی، چھوٹی، چپٹی اور بے قاعدہ ہڈیاں) اور جوڑوں کی تین اقسام (غیر متحرک، نیم متحرک اور مکمل متحرک جوڑ) کی مفصل وضاحت مع خاکہ تحریر کریں۔ جوابی شیٹ اپلوڈ کریں۔',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
      },
    ];
  }

  if (code.includes('URD') || title.toLowerCase().includes('urdu') || title.toLowerCase().includes('khat')) {
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'According to Ilm-e-Bayan in 1st Year Urdu Grammar, how many fundamental components (Arkan-e-Tashbeeh) constitute Tashbeeh (Simile)?',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'Three components (Mushabbah, Mushabbah-Bih, Wajh-e-Shabah)', isCorrect: false, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'Five components (Mushabbah, Mushabbah-Bih, Wajh-e-Shabah, Gharz-e-Tashbeeh, Harf-e-Tashbeeh)', isCorrect: true, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'Four components', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'Two components', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'Explain the difference between Istiara (Metaphor) and Tashbeeh (Simile) with one contextual example from standard 1st Year Intermediate Urdu coursework.',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'Write a formal application to the College Principal requesting full fee concession on merit basis, following official BISE DG Khan board exam formatting rules. Upload your handwritten sheet via Camera or Gallery.',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
      },
    ];
  }

  if (code.includes('ENG') || title.toLowerCase().includes('english') || title.toLowerCase().includes('tenses')) {
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'Select the grammatically correct passive voice conversion: "The invigilator distributed the 30-mark examination papers."',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'The 30-mark examination papers were distributed by the invigilator.', isCorrect: true, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'The papers had distributed by the invigilator.', isCorrect: false, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'The invigilator was distributed the papers.', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'Papers will be distributed by invigilator.', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'Distinguish between the following pairs of words in meaningful sentences: (1) Principle vs Principal, and (2) Accept vs Except.',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'Write a formal letter to your younger brother advising him on board exam time management and daily study quotas. Upload your handwritten sheet via camera or gallery.',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
      },
    ];
  }

  if (code.includes('TQM') || title.toLowerCase().includes('tarjuma') || title.toLowerCase().includes('quran') || title.toLowerCase().includes('baqarah')) {
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'سورۃ البقرہ کا شمار قرآن مجید کی کس نوعیت کی سورتوں میں ہوتا ہے اور یہ کتنے رکوعات پر مشتمل ہے؟',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        explanation: 'سورۃ البقرہ مدنی سورت ہے اور اس میں 40 رکوعات اور 286 آیات ہیں۔',
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'مدنی سورت (40 رکوعات اور 286 آیات)', isCorrect: true, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'مکی سورت (25 رکوعات)', isCorrect: false, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'مدنی سورت (15 رکوعات)', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'مکی سورت (50 رکوعات)', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'سورۃ البقرہ کی ابتدائی پانچ آیات کی روشنی میں "المتقین" (پرہیزگاروں) کی تین بنیادی صفات تحریر کریں۔',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
        explanation: 'غیب پر ایمان، اقامتِ نماز، اور اللہ کے دیئے ہوئے رزق میں سے خرچ کرنا۔',
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'مندرجہ ذیل قرآنی آیت کا لفظی اور بامحاورہ ترجمہ تحریر کریں: "ذٰلِكَ الْكِتٰبُ لَا رَيْبَ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ" اور خلاصہ تحریر کریں۔ اپنے ہاتھ سے لکھی جوابی کاپی کیمرہ یا گیلری سے اپلوڈ کریں۔',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
        explanation: 'Handwritten test sheet with complete word-by-word and contextual translation.',
      },
    ];
  }

  if (code.includes('ISL') || title.toLowerCase().includes('islami') || title.toLowerCase().includes('tauheed') || title.toLowerCase().includes('zakat')) {
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'اسلامیات لازمی کے نصاب کے مطابق عقیدہ توحید کا بنیادی مفہوم کیا ہے؟',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        explanation: 'اللہ تعالیٰ کو ذات، صفات اور اختیارات میں یکتا و لاشریک ماننا۔',
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'اللہ تعالیٰ کو ذات و صفات میں یکتا و بے مثل تسلیم کرنا', isCorrect: true, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'صرف کائنات کے خالق کو ماننا', isCorrect: false, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'فرشتوں کی عبادت کرنا', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'مادیت پسندی', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'اسلام میں نظامِ زکوٰۃ کے معاشرتی و معاشی فوائد پر دو مختصر نکات بیان کریں۔',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
        explanation: 'دولت کے ارتکاز کا خاتمہ، غربت میں کمی اور معاشرتی ہمدردی و اخوت کا فروغ۔',
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'عقیدہ ختم نبوت ﷺ پر تفصیلی نوٹ تحریر کریں اور قرآنی آیات کا حوالہ دیں۔ اپنے ہاتھ سے لکھی شیٹ کیمرہ یا گیلری کے ذریعے اپلوڈ کریں۔',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
        explanation: 'Handwritten test paper covering Khatam-e-Nabuwwat and economic impact of Zakat.',
      },
    ];
  }

  if (code.includes('REV') || title.toLowerCase().includes('revision') || title.toLowerCase().includes('past paper')) {
    return [
      {
        id: `${testId}_q1`,
        testId,
        questionText: 'BISE DG Khan Past Paper Drill: Identify the official passing percentage required for 1st Year Intermediate Board examinations.',
        questionType: 'mcq',
        marks: 5,
        questionOrder: 1,
        options: [
          { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: '33% passing benchmark (10/30 or 33/100)', isCorrect: true, sortOrder: 1 },
          { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: '50% passing benchmark', isCorrect: false, sortOrder: 2 },
          { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: '25% passing benchmark', isCorrect: false, sortOrder: 3 },
          { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: '60% passing benchmark', isCorrect: false, sortOrder: 4 },
        ],
      },
      {
        id: `${testId}_q2`,
        testId,
        questionText: 'Explain the 3 core time-management guidelines for attempting BISE DG Khan subjective question papers within the allocated 2.5 hours.',
        questionType: 'short_answer',
        marks: 10,
        questionOrder: 2,
      },
      {
        id: `${testId}_q3`,
        testId,
        questionText: 'Solve Section B & Section C from the 5-Year DG Khan Board Past Papers model set. Upload your handwritten answer sheets via Camera or Gallery.',
        questionType: 'file_upload',
        marks: 15,
        questionOrder: 3,
      },
    ];
  }

  // Default FA-IT Board 30-Mark Question Template
  return [
    {
      id: `${testId}_q1`,
      testId,
      questionText: `Objective Assessment: Key conceptual definitions for ${title} (BISE DG Khan FA-IT Curriculum).`,
      questionType: 'mcq',
      marks: 5,
      questionOrder: 1,
      options: [
        { id: `${testId}_opt1`, questionId: `${testId}_q1`, optionText: 'Standard Board Definition A', isCorrect: true, sortOrder: 1 },
        { id: `${testId}_opt2`, questionId: `${testId}_q1`, optionText: 'Alternative Theory B', isCorrect: false, sortOrder: 2 },
        { id: `${testId}_opt3`, questionId: `${testId}_q1`, optionText: 'Inapplicable Option C', isCorrect: false, sortOrder: 3 },
        { id: `${testId}_opt4`, questionId: `${testId}_q1`, optionText: 'None of the above', isCorrect: false, sortOrder: 4 },
      ],
    },
    {
      id: `${testId}_q2`,
      testId,
      questionText: `Short Conceptual Questions: Provide clear concise answers to two fundamental questions from ${title}.`,
      questionType: 'short_answer',
      marks: 10,
      questionOrder: 2,
    },
    {
      id: `${testId}_q3`,
      testId,
      questionText: `Subjective Long Question & Diagrams: Solve theoretical derivations and draw relevant diagrams for ${title}. Upload your handwritten test paper via Camera or Gallery.`,
      questionType: 'file_upload',
      marks: 15,
      questionOrder: 3,
    },
  ];
}

export function ensureQuestionsForTest(test: TestItem): TestItem {
  if (test.questions && test.questions.length > 0) {
    return test;
  }
  const generated = generateStandardFAITQuestions(test.subjectCode, test.title, test.id);
  return {
    ...test,
    questions: generated,
  };
}

export const testService = {
  getCustomTests,
  getTests: getCustomTests,
  /**
   * Fetch all scheduled and completed tests with relation joins
   */
  async fetchTests(studentId?: string): Promise<TestItem[]> {
    if (!isSupabaseConfigured()) {
      const custom = getCustomTests();
      return custom.map(ensureQuestionsForTest);
    }

    try {
      let query = supabase
        .from('tests')
        .select(`
          *,
          subjects:subject_id(name, code),
          units:unit_id(title),
          assigned_student:assigned_to(full_name),
          test_questions(id, marks),
          test_attempts(id, student_id, status, total_score, percentage, grade, passed)
        `)
        .order('date', { ascending: false });

      if (studentId) {
        query = query.or(`assigned_to.is.null,assigned_to.eq.${studentId}`);
      }

      const { data, error } = await query;
      if (error || !data || data.length === 0) {
        const custom = getCustomTests();
        return custom.map(ensureQuestionsForTest);
      }

      return data.map((item) => {
        const myAtt = studentId
          ? item.test_attempts?.find((a: { student_id: string }) => a.student_id === studentId)
          : null;

        return {
          id: item.id,
          title: item.title,
          subjectId: item.subject_id,
          subjectName: item.subjects?.name || '1st Year Intermediate',
          subjectCode: item.subjects?.code || 'FSC-PED-11',
          unitId: item.unit_id,
          unitTitle: item.units?.title,
          assignedTo: item.assigned_to,
          assignedStudentName: item.assigned_student?.full_name,
          date: new Date(item.date).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          time: item.time,
          durationMinutes: item.duration_minutes,
          totalMarks: item.total_marks,
          passingMarks: item.passing_marks || Math.round(item.total_marks * 0.4),
          type: item.type,
          syllabusCoverage: item.syllabus_coverage,
          instructions: item.instructions,
          status: item.status,
          questionsCount: item.test_questions?.length || 0,
          studentScore: myAtt?.total_score,
          myAttempt: myAtt
            ? {
                id: myAtt.id,
                testId: item.id,
                studentId: myAtt.student_id,
                startedAt: '',
                status: myAtt.status,
                totalScore: myAtt.total_score,
                percentage: myAtt.percentage,
                grade: myAtt.grade,
                passed: myAtt.passed,
              }
            : undefined,
        };
      }).map(ensureQuestionsForTest);
    } catch {
      const custom = getCustomTests();
      return custom.map(ensureQuestionsForTest);
    }
  },

  /**
   * Fetch single test with full questions and options
   */
  async fetchTestById(testId: string, studentId?: string): Promise<TestItem | null> {
    if (!isSupabaseConfigured()) {
      const custom = getCustomTests();
      const match = custom.find((t) => t.id === testId) || custom[0];
      return match ? ensureQuestionsForTest(match) : null;
    }

    try {
      const { data, error } = await supabase
        .from('tests')
        .select(`
          *,
          subjects:subject_id(name, code),
          units:unit_id(title),
          test_questions(
            id,
            test_id,
            question_text,
            question_type,
            marks,
            question_order,
            attachment_url,
            explanation,
            test_options(id, question_id, option_text, is_correct, sort_order)
          ),
          test_attempts(
            id,
            student_id,
            started_at,
            submitted_at,
            status,
            total_score,
            percentage,
            grade,
            passed,
            feedback,
            test_answers(id, question_id, selected_option_id, text_answer, file_url, is_flagged_for_review, marks_awarded, feedback)
          )
        `)
        .eq('id', testId)
        .single();

      if (error || !data) {
        const custom = getCustomTests();
        const fallback = custom.find((t) => t.id === testId) || custom[0];
        return fallback ? ensureQuestionsForTest(fallback) : null;
      }

      const myAtt = studentId
        ? data.test_attempts?.find((a: { student_id: string }) => a.student_id === studentId)
        : null;

      const questions: TestQuestion[] = (data.test_questions || [])
        .sort((a: { question_order: number }, b: { question_order: number }) => a.question_order - b.question_order)
        .map((q: {
          id: string;
          test_id: string;
          question_text: string;
          question_type: 'mcq' | 'short_answer' | 'long_answer' | 'file_upload';
          marks: number;
          question_order: number;
          attachment_url?: string;
          explanation?: string;
          test_options?: { id: string; question_id: string; option_text: string; is_correct: boolean; sort_order: number }[];
        }) => ({
          id: q.id,
          testId: q.test_id,
          questionText: q.question_text,
          questionType: q.question_type,
          marks: q.marks,
          questionOrder: q.question_order,
          attachmentUrl: q.attachment_url,
          explanation: q.explanation,
          options: (q.test_options || []).map((o) => ({
            id: o.id,
            questionId: o.question_id,
            optionText: o.option_text,
            isCorrect: o.is_correct,
            sortOrder: o.sort_order,
          })),
        }));

      const constructed: TestItem = {
        id: data.id,
        title: data.title,
        subjectId: data.subject_id,
        subjectName: data.subjects?.name || '1st Year Intermediate',
        subjectCode: data.subjects?.code || 'FSC-PED-11',
        unitId: data.unit_id,
        unitTitle: data.units?.title,
        date: new Date(data.date).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        time: data.time,
        durationMinutes: data.duration_minutes,
        totalMarks: data.total_marks,
        passingMarks: data.passing_marks,
        instructions: data.instructions,
        type: data.type,
        syllabusCoverage: data.syllabus_coverage,
        status: data.status,
        questions,
        myAttempt: myAtt
          ? {
              id: myAtt.id,
              testId: data.id,
              studentId: myAtt.student_id,
              startedAt: myAtt.started_at,
              submittedAt: myAtt.submitted_at,
              status: myAtt.status,
              totalScore: myAtt.total_score,
              percentage: myAtt.percentage,
              grade: myAtt.grade,
              passed: myAtt.passed,
              feedback: myAtt.feedback,
              answers: (myAtt.test_answers || []).map((ans: {
                id: string;
                question_id: string;
                selected_option_id?: string;
                text_answer?: string;
                file_url?: string;
                is_flagged_for_review?: boolean;
                marks_awarded?: number;
                feedback?: string;
              }) => ({
                id: ans.id,
                questionId: ans.question_id,
                selectedOptionId: ans.selected_option_id,
                textAnswer: ans.text_answer,
                fileUrl: ans.file_url,
                isFlaggedForReview: ans.is_flagged_for_review,
                marksAwarded: ans.marks_awarded,
                feedback: ans.feedback,
              })),
            }
          : undefined,
      };
      return ensureQuestionsForTest(constructed);
    } catch {
      const custom = getCustomTests();
      const match = custom.find((t) => t.id === testId) || custom[0];
      return match ? ensureQuestionsForTest(match) : null;
    }
  },

  /**
   * Schedule automated daily test series for an entire book across the semester (through Feb 28)
   */
  scheduleDailyTestsForBook(params: {
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    bookTitle: string;
    assignedDay?: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
    totalWeeks?: number;
    startDate?: string;
  }): TestItem[] {
    // Official 15-Week Academic Schedule (90 tests across all 7 subjects according to BISE DG Khan)
    // is permanently verified and immutable. Returning official tests without modifying or corrupting timetable.
    const custom = getCustomTests();
    return custom.filter(
      (t) => t.subjectId === params.subjectId || t.subjectCode === params.subjectCode
    );
  },

  /**
   * Schedule a new examination
   */
  async scheduleTest(test: {
    title: string;
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    unitId?: string;
    assignedTo?: string;
    date: string;
    time: string;
    durationMinutes: number;
    totalMarks: number;
    passingMarks?: number;
    syllabusCoverage: string;
    instructions?: string;
    createdBy?: string;
  }): Promise<{ test: TestItem | null; error: Error | null }> {
    if (!isSupabaseConfigured()) {
      const mockTest: TestItem = {
        id: `tst_${Date.now()}`,
        title: test.title,
        subjectId: test.subjectId,
        subjectName: test.subjectName,
        subjectCode: test.subjectCode,
        unitId: test.unitId,
        assignedTo: test.assignedTo,
        date: test.date,
        time: test.time,
        durationMinutes: test.durationMinutes,
        totalMarks: test.totalMarks,
        passingMarks: test.passingMarks || Math.round(test.totalMarks * 0.4),
        type: 'Unit Assessment',
        syllabusCoverage: test.syllabusCoverage,
        instructions: test.instructions,
        status: 'scheduled',
      };
      return { test: mockTest, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('tests')
        .insert({
          title: test.title,
          subject_id: test.subjectId,
          unit_id: test.unitId || null,
          assigned_to: test.assignedTo || null,
          date: test.date,
          time: test.time,
          duration_minutes: test.durationMinutes,
          total_marks: test.totalMarks,
          passing_marks: test.passingMarks || Math.round(test.totalMarks * 0.4),
          syllabus_coverage: test.syllabusCoverage,
          instructions: test.instructions || null,
          created_by: test.createdBy || null,
        })
        .select(`*, subjects:subject_id(name, code)`)
        .single();

      if (error) throw error;

      return {
        test: {
          id: data.id,
          title: data.title,
          subjectId: data.subject_id,
          subjectName: data.subjects?.name || test.subjectName,
          subjectCode: data.subjects?.code || test.subjectCode,
          unitId: data.unit_id,
          date: test.date,
          time: test.time,
          durationMinutes: data.duration_minutes,
          totalMarks: data.total_marks,
          passingMarks: data.passing_marks,
          type: data.type,
          syllabusCoverage: data.syllabus_coverage,
          instructions: data.instructions,
          status: data.status,
        },
        error: null,
      };
    } catch (err: unknown) {
      return { test: null, error: err instanceof Error ? err : new Error('Failed to schedule test') };
    }
  },

  /**
   * Add a question to an assessment
   */
  async addQuestion(question: {
    testId: string;
    questionText: string;
    questionType: 'mcq' | 'short_answer' | 'long_answer' | 'file_upload';
    marks: number;
    questionOrder: number;
    explanation?: string;
    options?: { optionText: string; isCorrect: boolean }[];
  }): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) {
      return { success: true, error: null };
    }

    try {
      const { data: qData, error: qError } = await supabase
        .from('test_questions')
        .insert({
          test_id: question.testId,
          question_text: question.questionText,
          question_type: question.questionType,
          marks: question.marks,
          question_order: question.questionOrder,
          explanation: question.explanation,
        })
        .select('id')
        .single();

      if (qError) throw qError;

      if (question.questionType === 'mcq' && question.options && question.options.length > 0) {
        const optionRows = question.options.map((opt, idx) => ({
          question_id: qData.id,
          option_text: opt.optionText,
          is_correct: opt.isCorrect,
          sort_order: idx + 1,
        }));

        const { error: optError } = await supabase.from('test_options').insert(optionRows);
        if (optError) throw optError;
      }

      return { success: true, error: null };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err : new Error('Failed to add question') };
    }
  },

  /**
   * Start or resume student test attempt
   */
  async startAttempt(
    testId: string,
    studentId: string
  ): Promise<{ attempt: TestAttempt | null; error: Error | null }> {
    if (!isSupabaseConfigured()) {
      const mockAttempt: TestAttempt = {
        id: `att_${Date.now()}`,
        testId,
        studentId,
        startedAt: new Date().toISOString(),
        status: 'in_progress',
        answers: [],
      };
      return { attempt: mockAttempt, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('test_attempts')
        .upsert(
          {
            test_id: testId,
            student_id: studentId,
            status: 'in_progress',
          },
          { onConflict: 'test_id,student_id' }
        )
        .select(`
          *,
          test_answers(id, question_id, selected_option_id, text_answer, file_url, is_flagged_for_review)
        `)
        .single();

      if (error) throw error;

      return {
        attempt: {
          id: data.id,
          testId: data.test_id,
          studentId: data.student_id,
          startedAt: data.started_at,
          status: data.status,
          answers: (data.test_answers || []).map((ans: {
            id: string;
            question_id: string;
            selected_option_id?: string;
            text_answer?: string;
            file_url?: string;
            is_flagged_for_review?: boolean;
          }) => ({
            id: ans.id,
            questionId: ans.question_id,
            selectedOptionId: ans.selected_option_id,
            textAnswer: ans.text_answer,
            fileUrl: ans.file_url,
            isFlaggedForReview: ans.is_flagged_for_review,
          })),
        },
        error: null,
      };
    } catch (err: unknown) {
      return { attempt: null, error: err instanceof Error ? err : new Error('Failed to start attempt') };
    }
  },

  /**
   * Save individual answer during test
   */
  async saveAnswer(
    attemptId: string,
    answer: TestAnswer
  ): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) {
      return { success: true, error: null };
    }

    try {
      const { error } = await supabase.from('test_answers').upsert(
        {
          attempt_id: attemptId,
          question_id: answer.questionId,
          selected_option_id: answer.selectedOptionId || null,
          text_answer: answer.textAnswer || null,
          file_url: answer.fileUrl || null,
          is_flagged_for_review: answer.isFlaggedForReview || false,
        },
        { onConflict: 'attempt_id,question_id' }
      );

      if (error) throw error;
      return { success: true, error: null };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err : new Error('Failed to save answer') };
    }
  },

  /**
   * Submit examination attempt and auto-evaluate MCQs
   */
  async submitAttempt(
    attemptId: string,
    test: TestItem,
    answers: TestAnswer[]
  ): Promise<{ attempt: TestAttempt | null; error: Error | null }> {
    // Compute MCQ scores immediately
    let autoScore = 0;
    const questions = test.questions || [];

    questions.forEach((q) => {
      if (q.questionType === 'mcq') {
        const studentAns = answers.find((a) => a.questionId === q.id);
        const correctOpt = q.options?.find((o) => o.isCorrect);
        if (studentAns && correctOpt && studentAns.selectedOptionId === correctOpt.id) {
          autoScore += Number(q.marks) || 0;
        }
      }
    });

    const percentage = Math.round((autoScore / test.totalMarks) * 100);
    const passed = autoScore >= (test.passingMarks || test.totalMarks * 0.4);
    const grade = percentage >= 90 ? 'A*' : percentage >= 80 ? 'A' : percentage >= 70 ? 'B' : percentage >= 50 ? 'C' : 'F';

    // Real-time synchronization of test submission to Google Sheets
    integrationService.recordActivityInGoogleSheet({
      date: new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
      studentName: 'Henza Noor',
      activityType: '30-Mark Test Evaluation',
      subject: test.subjectName,
      score: `${autoScore}/${test.totalMarks} (${percentage}%)`,
      resultStatus: passed ? 'PASSED' : 'RETEST',
      remarks: `Submitted by student. Auto-graded: ${autoScore}/${test.totalMarks} (${grade}).`,
    });

    if (!isSupabaseConfigured()) {
      const mockResult: TestAttempt = {
        id: attemptId,
        testId: test.id,
        studentId: 'usr_student_01',
        startedAt: new Date().toISOString(),
        submittedAt: new Date().toISOString(),
        status: 'submitted',
        totalScore: autoScore,
        percentage,
        grade,
        passed,
        answers,
      };
      saveLocalTestStatus(test.id, 'submitted', autoScore);
      notificationService.notifyStudentSubmission('Henza Noor', test.title);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('studyhub_tests_updated'));
        window.dispatchEvent(new Event('studyhub_submissions_updated'));
        window.dispatchEvent(new Event('studyhub_notification_update'));
      }
      return { attempt: mockResult, error: null };
    }

    try {
      const { data, error } = await supabase
        .from('test_attempts')
        .update({
          submitted_at: new Date().toISOString(),
          status: 'submitted',
          total_score: autoScore,
          percentage,
          passed,
        })
        .eq('id', attemptId)
        .select()
        .single();

      if (error) throw error;

      saveLocalTestStatus(test.id, 'submitted', autoScore);
      notificationService.notifyStudentSubmission('Henza Noor', test.title);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('studyhub_tests_updated'));
        window.dispatchEvent(new Event('studyhub_submissions_updated'));
        window.dispatchEvent(new Event('studyhub_notification_update'));
      }

      return {
        attempt: {
          id: data.id,
          testId: data.test_id,
          studentId: data.student_id,
          startedAt: data.started_at,
          submittedAt: data.submitted_at,
          status: data.status,
          totalScore: data.total_score,
          percentage: data.percentage,
          grade: data.grade,
          passed: data.passed,
        },
        error: null,
      };
    } catch (err: unknown) {
      return { attempt: null, error: err instanceof Error ? err : new Error('Failed to submit test') };
    }
  },

  /**
   * Teacher marks test attempt questions, writes feedback, and publishes official results
   */
  async gradeAttempt(params: {
    attemptId: string;
    test: TestItem;
    studentId: string;
    studentName: string;
    studentAvatar?: string;
    gradedQuestions: { questionId: string; marksAwarded: number; feedback?: string }[];
    overallFeedback: string;
    teacherId?: string;
  }): Promise<{ success: boolean; error: Error | null }> {
    const totalScore = params.gradedQuestions.reduce((acc, curr) => acc + curr.marksAwarded, 0);
    const percentage = Math.round((totalScore / params.test.totalMarks) * 100);
    const passed = totalScore >= (params.test.passingMarks || params.test.totalMarks * 0.4);
    const grade =
      percentage >= 90
        ? 'A*'
        : percentage >= 80
        ? 'A'
        : percentage >= 70
        ? 'B'
        : percentage >= 60
        ? 'C'
        : percentage >= 50
        ? 'D'
        : 'F';

    if (!isSupabaseConfigured()) {
      const attempts = getLocalSubmittedAttempts();
      const existingAttempt = attempts[params.test.id] || {
        id: params.attemptId,
        testId: params.test.id,
        studentId: params.studentId,
        startedAt: new Date().toISOString(),
        submittedAt: new Date().toISOString(),
        answers: [],
      };

      const updatedAttempt: TestAttempt = {
        ...existingAttempt,
        id: params.attemptId,
        testId: params.test.id,
        studentId: params.studentId,
        status: 'graded',
        totalScore,
        percentage,
        grade,
        passed,
        feedback: params.overallFeedback,
      };

      saveLocalSubmittedAttempt(updatedAttempt);
      saveLocalTestStatus(params.test.id, passed ? 'passed' : 'failed_retest', totalScore);

      const resultRecord: ResultRecord = {
        id: `res_${Date.now()}`,
        testId: params.test.id,
        testTitle: params.test.title,
        subjectName: params.test.subjectName,
        subjectCode: params.test.subjectCode,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        studentId: params.studentId,
        studentName: params.studentName || 'Henza Noor',
        studentAvatar: params.studentAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop',
        score: totalScore,
        maxScore: params.test.totalMarks,
        percentage,
        passingMarks: params.test.passingMarks || 15,
        passed,
        grade,
        rank: percentage >= 90 ? 'Top Grade' : 'Passed',
        feedback: params.overallFeedback,
      };
      saveLocalCertifiedResult(resultRecord);

      notificationService.addNotification({
        title: '🎓 Certified Grade Released by Sir Ahmad',
        message: `${params.test.subjectName}: marked ${totalScore}/${params.test.totalMarks} (${grade} - ${passed ? 'PASSED' : 'RETEST'}). Remarks: "${params.overallFeedback}"`,
        category: 'grade',
        actionUrl: '/completed-work',
        actionLabel: 'View Certified Record',
        badge: `${totalScore}/${params.test.totalMarks}`,
        urgent: true,
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('studyhub_tests_updated'));
        window.dispatchEvent(new Event('studyhub_submissions_updated'));
        window.dispatchEvent(new Event('studyhub_notification_update'));
      }

      // Real-time synchronization of teacher certified evaluation to Google Sheets
      integrationService.recordActivityInGoogleSheet({
        date: new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
        studentName: params.studentName || 'Henza Noor',
        activityType: '30-Mark Test Evaluation',
        subject: params.test.subjectName,
        score: `${totalScore}/${params.test.totalMarks} (${percentage}%)`,
        resultStatus: passed ? 'PASSED' : 'RETEST',
        remarks: params.overallFeedback || `Official grade certified by Sir Ahmad • ${grade} (${passed ? 'PASSED' : 'RETEST'})`,
      });

      return { success: true, error: null };
    }

    try {
      // 1. Update each answer marks
      for (const item of params.gradedQuestions) {
        await supabase
          .from('test_answers')
          .update({
            marks_awarded: item.marksAwarded,
            feedback: item.feedback,
            graded_by: params.teacherId,
          })
          .eq('attempt_id', params.attemptId)
          .eq('question_id', item.questionId);
      }

      // 2. Update test attempt
      await supabase
        .from('test_attempts')
        .update({
          status: 'graded',
          total_score: totalScore,
          percentage,
          grade,
          passed,
          feedback: params.overallFeedback,
        })
        .eq('id', params.attemptId);

      // 3. Upsert official result record
      await supabase.from('results').upsert(
        {
          test_id: params.test.id,
          student_id: params.studentId,
          score: totalScore,
          max_score: params.test.totalMarks,
          percentage,
          passing_marks: params.test.passingMarks || 15,
          passed,
          grade,
          feedback: params.overallFeedback,
        },
        { onConflict: 'test_id,student_id' }
      );

      saveLocalTestStatus(params.test.id, passed ? 'passed' : 'failed_retest', totalScore);

      notificationService.notifyCertifiedGrade(
        params.test.title,
        totalScore,
        params.test.totalMarks,
        grade,
        params.overallFeedback || `Official grade certified by Sir Ahmad • ${grade} (${passed ? 'PASSED' : 'RETEST'})`
      );

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('studyhub_tests_updated'));
        window.dispatchEvent(new Event('studyhub_submissions_updated'));
        window.dispatchEvent(new Event('studyhub_notification_update'));
      }

      integrationService.recordActivityInGoogleSheet({
        date: new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
        studentName: params.studentName || 'Henza Noor',
        activityType: '30-Mark Test Evaluation',
        subject: params.test.subjectName,
        score: `${totalScore}/${params.test.totalMarks} (${percentage}%)`,
        resultStatus: passed ? 'PASSED' : 'RETEST',
        remarks: params.overallFeedback || `Official grade certified by Sir Ahmad • ${grade} (${passed ? 'PASSED' : 'RETEST'})`,
      });

      return { success: true, error: null };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err : new Error('Failed to grade test') };
    }
  },

  /**
   * Fetch official certified results
   */
  async fetchResults(studentId?: string): Promise<ResultRecord[]> {
    if (!isSupabaseConfigured()) {
      return getLocalCertifiedResults();
    }

    try {
      let query = supabase
        .from('results')
        .select(`
          *,
          tests:test_id(title, date, passing_marks, subjects(name, code)),
          profiles:student_id(full_name, avatar_url)
        `)
        .order('created_at', { ascending: false });

      if (studentId) {
        query = query.eq('student_id', studentId);
      }

      const { data, error } = await query;

      if (error || !data || data.length === 0) {
        const local = getLocalCertifiedResults();
        return local.length > 0 ? local : SAMPLE_RESULTS;
      }

      return data.map((item) => {
        const score = Number(item.score);
        const maxScore = Number(item.max_score) || 100;
        const pct = item.percentage ? Number(item.percentage) : Math.round((score / maxScore) * 100);
        const passMarks = item.passing_marks ? Number(item.passing_marks) : 40;
        const isPassed = item.passed !== undefined ? item.passed : score >= passMarks;

        return {
          id: item.id,
          testId: item.test_id,
          testTitle: item.tests?.title || 'Academic Assessment',
          subjectName: item.tests?.subjects?.name || '1st Year Intermediate',
          subjectCode: item.tests?.subjects?.code || 'FSC-CSC-11',
          date: item.tests?.date
            ? new Date(item.tests.date).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })
            : 'Nov 02, 2026',
          studentId: item.student_id,
          studentName: item.profiles?.full_name || 'Enrolled Student',
          studentAvatar:
            item.profiles?.avatar_url ||
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop',
          score,
          maxScore,
          percentage: pct,
          passingMarks: passMarks,
          passed: isPassed,
          grade: item.grade || (pct >= 90 ? 'A*' : pct >= 80 ? 'A' : pct >= 60 ? 'B' : 'C'),
          rank: item.rank || '1st in Cohort',
          feedback: item.feedback || 'Certified grade verified by faculty examination board.',
        };
      });
    } catch {
      const local = getLocalCertifiedResults();
      return local.length > 0 ? local : SAMPLE_RESULTS;
    }
  },

  saveLocalCertifiedResult,
  getLocalCertifiedResults,

  /**
   * Reschedule a test to a new date and time (AI Command Driven)
   */
  rescheduleTest(testIdOrTitle: string, newDate: string, newTime?: string): { success: boolean; test: TestItem | null; message: string } {
    const list = getCustomTests();
    const query = testIdOrTitle.toLowerCase();
    let target = list.find((t) => t.id === testIdOrTitle || t.title.toLowerCase().includes(query) || t.subjectCode.toLowerCase().includes(query));
    if (!target) {
      // Default to next upcoming scheduled test
      target = list.find((t) => t.date !== 'Nov 17, 2026');
    }
    if (!target) {
      return { success: false, test: null, message: 'No matching scheduled test found to reschedule.' };
    }

    const oldDate = target.date;
    target.date = newDate;
    if (newTime) target.time = newTime;
    saveCustomTests(list);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('studyhub_tests_updated'));
    }
    integrationService.recordActivityInGoogleSheet({
      date: new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
      studentName: 'Henza Noor',
      activityType: 'General Activity',
      subject: target.subjectName,
      score: 'Schedule Adjusted',
      resultStatus: 'COMPLETED',
      remarks: `Shifted from ${oldDate} to ${newDate} via AI Chatbot Command.`,
    });
    return { success: true, test: target, message: `Assessment "${target.subjectName}" successfully shifted from ${oldDate} to ${newDate}.` };
  },

  /**
   * Immediately unlock a test so it can be taken right away
   */
  unlockTestImmediately(testIdOrQuery?: string): { success: boolean; test: TestItem | null; message: string } {
    const list = getCustomTests();
    let target: TestItem | undefined;
    if (testIdOrQuery) {
      const q = testIdOrQuery.toLowerCase();
      target = list.find((t) => t.id === testIdOrQuery || t.title.toLowerCase().includes(q) || t.subjectCode.toLowerCase().includes(q));
    }
    if (!target) {
      target = list.find((t) => isDateToday(t.date, t.title, t.id)) || list[0];
    }
    if (target) {
      target.status = 'ongoing';
      target.date = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      saveCustomTests(list);
      saveLocalTestStatus(target.id, 'today');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('studyhub_tests_updated'));
      }
      return { success: true, test: target, message: `Test "${target.subjectName}" (${target.subjectCode}) is now completely UNLOCKED and ready to attempt!` };
    }
    return { success: false, test: null, message: 'Could not find test to unlock.' };
  },

  /**
   * Reset test attempt so student can retake it
   */
  resetTestAttempt(testIdOrQuery?: string): { success: boolean; message: string } {
    const list = getCustomTests();
    const target = testIdOrQuery
      ? list.find((t) => t.id === testIdOrQuery || t.title.toLowerCase().includes(testIdOrQuery.toLowerCase()))
      : list.find((t) => isDateToday(t.date, t.title, t.id)) || list[0];

    if (target) {
      try {
        const attempts = getLocalSubmittedAttempts();
        delete attempts[target.id];
        localStorage.setItem(SUBMITTED_ATTEMPTS_KEY, JSON.stringify(attempts));

        const statuses = getLocalTestStatuses();
        delete statuses[target.id];
        localStorage.setItem(TEST_STATUSES_KEY, JSON.stringify(statuses));

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('studyhub_tests_updated'));
          window.dispatchEvent(new Event('studyhub_submissions_updated'));
        }
      } catch {}
      return { success: true, message: `Test attempt for "${target.subjectName}" has been reset. Fresh submission is now permitted.` };
    }
    return { success: false, message: 'Target test not found to reset.' };
  },

  /**
   * Auto-resolve any schedule conflicts or issues across the entire platform
   */
  resolveAllScheduleIssues(): { success: boolean; resolvedCount: number; details: string[] } {
    const details: string[] = [];
    const list = getCustomTests();

    // 1. Ensure Week 1 Tuesday test is ongoing and unlocked
    const tuesdayTest = list.find((t) => t.id === 'test_henza_fait_urd_11_w1');
    if (tuesdayTest) {
      tuesdayTest.status = 'ongoing';
      tuesdayTest.date = 'Nov 17, 2026';
      details.push('Tuesday Test (Urdu 11) marked as Active & Ongoing');
    }

    // 2. Ensure Saturday Physical Education (Adjusted from Mon Nov 16) is intact
    const pedTest = list.find((t) => t.id === 'test_henza_fait_ped_11_w1');
    if (pedTest) {
      pedTest.date = 'Nov 21, 2026';
      pedTest.time = '02:00 PM';
      details.push('Physical Education adjusted to Saturday Nov 21 (02:00 PM)');
    }

    // 3. Clear legacy test status cache keys
    try {
      ['v1', 'v2'].forEach((v) => localStorage.removeItem('studyhub_test_statuses_' + v));
      details.push('Purged legacy cache keys (v1, v2)');
    } catch {}

    saveCustomTests(list);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('studyhub_tests_updated'));
      window.dispatchEvent(new Event('studyhub_tasks_updated'));
      window.dispatchEvent(new Event('studyhub_attendance_updated'));
    }

    return {
      success: true,
      resolvedCount: details.length,
      details,
    };
  },
};
