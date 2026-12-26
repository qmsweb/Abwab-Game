/* ============================================================
   التحقق من ملفات بيانات أبواب (data/*.js)
   يعمل بـ Node بلا أي حزم خارجية:
     node tools/validate.js
   يخرج بالرمز 1 عند وجود أي خطأ.
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const ALLOWED_TYPES = ['text', 'image', 'images', 'audio', 'sound', 'mp3'];
const DIFFICULTY_ALIASES = {
  easy: 1,
  medium: 2,
  hard: 3,
  'very hard': 4,
  'سهل': 1,
  'متوسط': 2,
  'صعب': 3,
  'صعب جدًا': 4
};

function normalizeText(value) {
  return String(value == null ? '' : value)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0621-\u064Aa-zA-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function questionKey(q) {
  return normalizeText(q.question) + '|' + normalizeText(q.answer);
}

function normalizeQuestionType(value) {
  const type = String(value == null ? '' : value).trim().toLowerCase();
  if (type === 'image' || type === 'images') return type;
  if (type === 'audio' || type === 'sound' || type === 'mp3') return 'audio';
  return 'text';
}

function resolveDifficulty(raw, levels) {
  const value = raw.difficulty != null ? raw.difficulty : raw.level;
  if (typeof value === 'string') {
    const alias = DIFFICULTY_ALIASES[value.trim().toLowerCase()];
    if (alias) return alias;
  }

  const numeric = Number(value);
  if (Number.isInteger(numeric) && numeric >= 1 && numeric <= levels.length) return numeric;

  const pointCandidate = raw.points != null ? Number(raw.points) : Number(raw.level);
  const pointIndex = levels.indexOf(pointCandidate);
  if (pointIndex > -1) return pointIndex + 1;

  return 1;
}

function audioPathOf(raw) {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    return String(raw.src || raw.audio || '').trim();
  }
  return '';
}

function hasAudioPath(q) {
  if (audioPathOf(q.audio)) return true;
  if (Array.isArray(q.audios)) {
    return q.audios.some(function (item) { return !!audioPathOf(item); });
  }
  return false;
}

function main() {
  const errors = [];
  const warnings = [];

  if (!fs.existsSync(dataDir)) {
    console.error('✖ مجلد data/ غير موجود.');
    process.exit(1);
  }

  const files = fs.readdirSync(dataDir)
    .filter(function (name) { return name.endsWith('.js'); })
    .sort();

  if (!files.length) {
    console.error('✖ لا توجد ملفات بيانات في data/.');
    process.exit(1);
  }

  const sandbox = { window: {}, console: console };
  vm.createContext(sandbox);

  files.forEach(function (name) {
    const filePath = path.join(dataDir, name);
    const code = fs.readFileSync(filePath, 'utf8');
    try {
      vm.runInContext(code, sandbox, { filename: filePath });
    } catch (err) {
      errors.push('خطأ في تحميل ' + name + ': ' + err.message);
    }
  });

  const doors = Array.isArray(sandbox.window.JEEM_DOORS) ? sandbox.window.JEEM_DOORS : [];
  if (!doors.length) {
    console.error('✖ لم يُسجَّل أي باب في window.JEEM_DOORS.');
    process.exit(1);
  }

  const seenDoors = new Set();
  const seenIds = new Set();
  const seenQuestions = new Set();

  console.log('تحميل ' + files.length + ' ملف بيانات، و' + doors.length + ' بابًا:');

  doors.forEach(function (door, doorIndex) {
    if (!door || typeof door !== 'object') {
      errors.push('باب غير صالح في الفهرس ' + doorIndex);
      return;
    }

    const doorId = String(door.id == null ? '' : door.id).trim();
    const doorName = String(door.name == null ? '' : door.name).trim() || '(بلا اسم)';
    if (!doorId) {
      errors.push('باب بلا معرّف: «' + doorName + '»');
    } else if (seenDoors.has(doorId)) {
      errors.push('معرّف باب مكرر: ' + doorId);
    } else {
      seenDoors.add(doorId);
    }

    const levels = (Array.isArray(door.levels) ? door.levels : [100, 200, 300, 400])
      .map(Number)
      .filter(function (value) { return value > 0; });
    const doorLevels = Array.from(new Set(levels.length ? levels : [100, 200, 300, 400]));
    const counts = {};
    doorLevels.forEach(function (points) { counts[points] = 0; });

    const source = Array.isArray(door.bank) ? door.bank
      : Array.isArray(door.questions) ? door.questions
        : [];

    if (!source.length) {
      errors.push('الباب «' + doorName + '» بلا أسئلة (bank فارغ).');
    }

    source.forEach(function (raw, index) {
      const label = 'الباب «' + doorName + '» — السؤال ' + (raw && raw.id ? raw.id : '#' + (index + 1));
      if (!raw || typeof raw !== 'object') {
        errors.push(label + ': ليس كائنًا صالحًا.');
        return;
      }

      const q = Object.assign({}, raw);
      q.id = String(q.id == null ? '' : q.id).trim();
      q.question = String(q.question == null ? '' : q.question).trim();
      q.answer = String(q.answer == null ? '' : q.answer).trim();

      if (!q.id) {
        warnings.push(label + ': معرّف مفقود (سيُولَّد تلقائيًا عند التشغيل).');
      } else if (seenIds.has(q.id)) {
        errors.push(label + ': معرّف سؤال مكرر.');
      } else {
        seenIds.add(q.id);
      }

      if (!q.question) errors.push(label + ': نص السؤال فارغ.');
      if (!q.answer) errors.push(label + ': الإجابة فارغة.');

      const rawType = q.type == null ? '' : String(q.type).trim();
      const typeLower = rawType.toLowerCase();
      const type = normalizeQuestionType(q.type);
      if (rawType && ALLOWED_TYPES.indexOf(typeLower) === -1) {
        errors.push(label + ': نوع وسائط غير معروف: ' + rawType);
      }
      if (type === 'audio' && !hasAudioPath(q)) {
        errors.push(label + ': نوعه audio بلا مسار صوتي.');
      }

      if (q.question && q.answer) {
        const signature = questionKey(q);
        if (seenQuestions.has(signature)) {
          errors.push(label + ': سؤال وإجابة مكرران بعد التطبيع.');
        } else {
          seenQuestions.add(signature);
        }
      }

      const difficulty = resolveDifficulty(raw, doorLevels);
      const points = doorLevels[difficulty - 1];
      if (Object.prototype.hasOwnProperty.call(counts, points)) counts[points] += 1;
    });

    const parts = doorLevels.map(function (points) {
      return points + '=' + counts[points];
    });
    const total = doorLevels.reduce(function (sum, points) { return sum + counts[points]; }, 0);
    console.log('  • ' + doorName + ' (' + (doorId || '?') + '): ' +
      parts.join('، ') + ' | المجموع ' + total);

    doorLevels.forEach(function (points) {
      if (counts[points] < 2) {
        errors.push('الباب «' + doorName + '»: مستوى ' + points +
          ' نقطة يحتاج سؤالين على الأقل، والمتوفر ' + counts[points] + '.');
      }
    });
  });

  if (warnings.length) {
    console.log('\nتنبيهات (' + warnings.length + '):');
    warnings.forEach(function (message) { console.log('  ! ' + message); });
  }

  if (errors.length) {
    console.error('\n✖ فشل التحقق (' + errors.length + ' خطأ):');
    errors.forEach(function (message) { console.error('  - ' + message); });
    process.exit(1);
  }

  console.log('\n✔ نجح التحقق من ' + doors.length + ' بابًا في ' + files.length + ' ملفًا.');
}

main();
