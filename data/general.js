/* ============================================================
   باب: الأسئلة العامة
   ------------------------------------------------------------
   «bank» هو بنك أسئلة الباب، ويحتوي أسئلة أكثر من أزرار اللوحة.
   المحرك يوزّع تلقائيًا سؤالين لكل مستوى (واحد لكل فريق):
     difficulty: 1  → المستوى 100 نقطة (سهل)
     difficulty: 2  → المستوى 200 نقطة (متوسط)
     difficulty: 3  → المستوى 300 نقطة (صعب)
   ويمكن استخدام level: 1/2/3 أو points: 100/200/300 بدلًا منها.
   كل سؤال يحتاج: id فريد، question، answer، ودائمتًّا difficulty.
   لا تكرر السؤال نفسه في الباب نفسه أو في الأبواب الأخرى.
   أنواع الوسائط: type: 'text' (نص فقط) أو 'image'/'images' (صور)
   أو 'audio' مع audio: 'audio/file.mp3' (مشغل صوت المتصفح).
   ============================================================ */
window.JEEM_DOORS = window.JEEM_DOORS || [];

window.JEEM_DOORS.push({
  id: 'general',
  name: 'الأسئلة العامة',
  desc: 'معلومات عامة متنوعة',
  icon: 'general',
  levels: [100, 200, 300],
  bank: [
    /* ===== المستوى الأول: سهل (100) ===== */
    {
      id: 'general-e1',
      difficulty: 1,
      type: 'text',
      question: 'ما أكبر دولة عربية من حيث المساحة؟',
      answer: 'الجزائر'
    },
    {
      id: 'general-e2',
      difficulty: 1,
      type: 'text',
      question: 'ما العملة الرسمية في اليابان؟',
      answer: 'الين الياباني'
    },
    {
      id: 'general-e3',
      difficulty: 1,
      type: 'text',
      question: 'ما عاصمة المملكة العربية السعودية؟',
      answer: 'الرياض'
    },
    {
      id: 'general-e4',
      difficulty: 1,
      type: 'text',
      question: 'ما الكوكب المعروف بالكوكب الأحمر؟',
      answer: 'المريخ'
    },
    {
      id: 'general-e5',
      difficulty: 1,
      type: 'text',
      question: 'ما أكبر محيط في العالم؟',
      answer: 'المحيط الهادئ'
    },
    {
      id: 'general-e6',
      difficulty: 1,
      type: 'text',
      question: 'كم عدد أيام السنة الميلادية غير الكبيسة؟',
      answer: '365 يومًا'
    },
    {
      id: 'general-e7',
      difficulty: 1,
      type: 'text',
      question: 'ما العضو الذي يضخ الدم في جسم الإنسان؟',
      answer: 'القلب'
    },
    {
      id: 'general-e8',
      difficulty: 1,
      type: 'text',
      question: 'في أي قارة تقع دولة مصر؟',
      answer: 'قارة أفريقيا'
    },
    {
      id: 'general-e9',
      difficulty: 1,
      type: 'text',
      question: 'ما عاصمة دولة الإمارات العربية المتحدة؟',
      answer: 'أبوظبي'
    },
    {
      id: 'general-e10',
      difficulty: 1,
      type: 'text',
      question: 'كم عدد ألوان قوس قزح؟',
      answer: 'سبعة ألوان'
    },
    {
      id: 'general-e11',
      difficulty: 1,
      type: 'text',
      question: 'ما الحيوان الذي يُلقّب بسفينة الصحراء؟',
      answer: 'الجمل'
    },
    {
      id: 'general-e12',
      difficulty: 1,
      type: 'text',
      question: 'ما الجهاز الذي يُستخدم لقياس درجة الحرارة؟',
      answer: 'ميزان الحرارة (الترمومتر)'
    },
    {
      id: 'general-e13',
      difficulty: 1,
      type: 'text',
      question: 'كم عدد لاعبي الفريق الواحد داخل الملعب في مباراة كرة القدم؟',
      answer: 'أحد عشر لاعبًا'
    },
    {
      id: 'general-e14',
      difficulty: 1,
      type: 'text',
      question: 'ما أسرع حيوان بري في العالم؟',
      answer: 'الفهد (الشيتا)'
    },

    /* ===== المستوى الثاني: متوسط (200) ===== */
    {
      id: 'general-m1',
      difficulty: 2,
      type: 'text',
      question: 'في أي قارة تقع دولة البرازيل؟',
      answer: 'أمريكا الجنوبية'
    },
    {
      id: 'general-m2',
      difficulty: 2,
      type: 'text',
      question: 'ما المضيق الذي يفصل المغرب عن إسبانيا؟',
      answer: 'مضيق جبل طارق'
    },
    {
      id: 'general-m3',
      difficulty: 2,
      type: 'text',
      question: 'ما العنصر الكيميائي الذي رمزه Fe؟',
      answer: 'الحديد'
    },
    {
      id: 'general-m4',
      difficulty: 2,
      type: 'text',
      question: 'ما أعلى قمة جبلية في العالم؟',
      answer: 'قمة إيفرست'
    },
    {
      id: 'general-m5',
      difficulty: 2,
      type: 'text',
      question: 'في أي سنة هبط الإنسان على سطح القمر لأول مرة؟',
      answer: 'عام 1969'
    },
    {
      id: 'general-m6',
      difficulty: 2,
      type: 'text',
      question: 'كم عدد الدول الأعضاء في جامعة الدول العربية؟',
      answer: '22 دولة'
    },
    {
      id: 'general-m7',
      difficulty: 2,
      type: 'text',
      question: 'من أول رئيس للولايات المتحدة الأمريكية؟',
      answer: 'جورج واشنطن'
    },
    {
      id: 'general-m8',
      difficulty: 2,
      type: 'text',
      question: 'ما الدولة المعروفة ببلاد الشمس المشرقة؟',
      answer: 'اليابان'
    },
    /* ===== سؤال صوتي تجريبي (mp3) =====
       type: 'audio' + audio: مسار الملف داخل مجلد audio/
       يمكن إضافة hint وaudioLabel اختياريًا. */
    {
      id: 'general-m9',
      difficulty: 2,
      type: 'audio',
      audio: 'audio/demo-general.mp3',
      audioLabel: 'لحن موسيقي',
      hint: 'لحن مشهور جدًا يُعزف في مناسبة سنوية يحتفل بها الناس.',
      question: 'استمع إلى اللحن، ما المناسبة التي تُعزف لها هذه الأغنية عادةً؟',
      answer: 'عيد ميلاد سعيد (Happy Birthday)'
    },
    {
      id: 'general-m10',
      difficulty: 2,
      type: 'text',
      question: 'ما أكبر دولة في العالم من حيث المساحة؟',
      answer: 'روسيا'
    },
    {
      id: 'general-m11',
      difficulty: 2,
      type: 'text',
      question: 'كم عدد القارات في العالم؟',
      answer: 'سبع قارات'
    },
    {
      id: 'general-m12',
      difficulty: 2,
      type: 'text',
      question: 'في أي مدينة يقع مقر الأمم المتحدة؟',
      answer: 'نيويورك'
    },
    {
      id: 'general-m13',
      difficulty: 2,
      type: 'text',
      question: 'كم عدد العظام في جسم الإنسان البالغ؟',
      answer: '206 عظمة'
    },
    {
      id: 'general-m14',
      difficulty: 2,
      type: 'text',
      question: 'من مؤلف رواية «البؤساء»؟',
      answer: 'فيكتور هوغو'
    },

    /* ===== المستوى الثالث: صعب (300) ===== */
    {
      id: 'general-h1',
      difficulty: 3,
      type: 'text',
      question: 'ما أطول سلسلة جبال في العالم؟',
      answer: 'سلسلة جبال الأنديز'
    },
    {
      id: 'general-h2',
      difficulty: 3,
      type: 'text',
      question: 'ما أكبر بحر داخلي مغلق في العالم؟',
      answer: 'بحر قزوين'
    },
    {
      id: 'general-h3',
      difficulty: 3,
      type: 'text',
      question: 'ما أعلى شلال في العالم؟',
      answer: 'شلالات آنجل في فنزويلا'
    },
    {
      id: 'general-h4',
      difficulty: 3,
      type: 'text',
      question: 'في أي سنة تأسست منظمة الأمم المتحدة؟',
      answer: 'عام 1945'
    },
    {
      id: 'general-h5',
      difficulty: 3,
      type: 'text',
      question: 'ما أصغر دولة في العالم من حيث المساحة؟',
      answer: 'الفاتيكان'
    },
    {
      id: 'general-h6',
      difficulty: 3,
      type: 'text',
      question: 'ما الغاز الأكثر وفرة في الغلاف الجوي للأرض؟',
      answer: 'النيتروجين'
    },
    {
      id: 'general-h7',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم أعمق نقطة معروفة في المحيطات؟',
      answer: 'خندق ماريانا'
    },
    {
      id: 'general-h8',
      difficulty: 3,
      type: 'text',
      question: 'ما الدولة الوحيدة التي تشغل قارة كاملة؟',
      answer: 'أستراليا'
    },
    {
      id: 'general-h9',
      difficulty: 3,
      type: 'text',
      question: 'ما أعمق بحيرة في العالم؟',
      answer: 'بحيرة بايكال'
    },
    {
      id: 'general-h10',
      difficulty: 3,
      type: 'text',
      question: 'ما أكبر عضو داخلي في جسم الإنسان؟',
      answer: 'الكبد'
    },
    {
      id: 'general-h11',
      difficulty: 3,
      type: 'text',
      question: 'من أول إنسان صعد إلى الفضاء ودور حول الأرض؟',
      answer: 'يوري غاغارين'
    },
    {
      id: 'general-h12',
      difficulty: 3,
      type: 'text',
      question: 'في أي سنة أعلنت الولايات المتحدة الأمريكية استقلالها؟',
      answer: 'عام 1776'
    },
    {
      id: 'general-h13',
      difficulty: 3,
      type: 'text',
      question: 'من الرسام الإسباني صاحب لوحة «غرنيكا»؟',
      answer: 'بابلو بيكاسو'
    },
    {
      id: 'general-h14',
      difficulty: 3,
      type: 'text',
      question: 'ما الكوكب الذي تزيد مدة دورانه حول نفسه على مدة دورانه حول الشمس؟',
      answer: 'كوكب الزهرة'
    }
  ]
});