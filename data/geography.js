/* ============================================================
   باب: الجغرافيا
   ------------------------------------------------------------
   «bank» هو بنك أسئلة الباب، ويحتوي أسئلة أكثر من أزرار اللوحة.
   المحرك يوزّع تلقائيًا سؤالين لكل مستوى (واحد لكل فريق):
     difficulty: 1  → المستوى 100 نقطة (سهل)
     difficulty: 2  → المستوى 200 نقطة (متوسط)
     difficulty: 3  → المستوى 300 نقطة (صعب)
   كل سؤال يحتاج: id فريد، question، answer، ودائمًا difficulty.
   لا تكرر السؤال نفسه في الباب نفسه أو في الأبواب الأخرى.
   ============================================================ */
window.JEEM_DOORS = window.JEEM_DOORS || [];

window.JEEM_DOORS.push({
  id: 'geography',
  name: 'الجغرافيا',
  desc: 'عواصم وأعلام وأنهار ومعالم',
  icon: 'geography',
  levels: [100, 200, 300],
  bank: [
    /* ===== المستوى الأول: سهل (100) ===== */
    {
      id: 'geography-e1',
      difficulty: 1,
      type: 'text',
      question: 'ما عاصمة مصر؟',
      answer: 'القاهرة'
    },
    {
      id: 'geography-e2',
      difficulty: 1,
      type: 'text',
      question: 'ما عاصمة المغرب؟',
      answer: 'الرباط'
    },
    {
      id: 'geography-e3',
      difficulty: 1,
      type: 'text',
      question: 'ما عاصمة الأردن؟',
      answer: 'عمّان'
    },
    {
      id: 'geography-e4',
      difficulty: 1,
      type: 'text',
      question: 'ما عاصمة إسبانيا؟',
      answer: 'مدريد'
    },
    {
      id: 'geography-e5',
      difficulty: 1,
      type: 'text',
      question: 'ما الدولة التي يتوسط علمها ورقة قيقب حمراء؟',
      answer: 'كندا'
    },
    {
      id: 'geography-e6',
      difficulty: 1,
      type: 'text',
      question: 'ما البحر الذي يفصل شبه الجزيرة العربية عن أفريقيا؟',
      answer: 'البحر الأحمر'
    },
    {
      id: 'geography-e7',
      difficulty: 1,
      type: 'text',
      question: 'ما أكبر صحراء حارة في العالم؟',
      answer: 'الصحراء الكبرى'
    },
    {
      id: 'geography-e8',
      difficulty: 1,
      type: 'text',
      question: 'ما أعلى قمة جبلية في أفريقيا؟',
      answer: 'جبل كليمنجارو'
    },
    {
      id: 'geography-e9',
      difficulty: 1,
      type: 'text',
      question: 'ما النهر الذي يجري في مصر ويصب في البحر المتوسط؟',
      answer: 'نهر النيل'
    },
    {
      id: 'geography-e10',
      difficulty: 1,
      type: 'text',
      question: 'في أي دولة تقع مدينة البندقية (فينيسيا)؟',
      answer: 'إيطاليا'
    },
    {
      id: 'geography-e11',
      difficulty: 1,
      type: 'text',
      question: 'ما عاصمة النرويج؟',
      answer: 'أوسلو'
    },
    {
      id: 'geography-e12',
      difficulty: 1,
      type: 'text',
      question: 'ما الدولة التي يتوسط علمها شجرة أرز خضراء؟',
      answer: 'لبنان'
    },
    {
      id: 'geography-e13',
      difficulty: 1,
      type: 'text',
      question: 'ما المحيط الذي يفصل بين سواحل أفريقيا الغربية وسواحل أمريكا الجنوبية؟',
      answer: 'المحيط الأطلسي'
    },
    {
      id: 'geography-e14',
      difficulty: 1,
      type: 'text',
      question: 'ما البحر الذي يفصل بين أوروبا وأفريقيا؟',
      answer: 'البحر المتوسط'
    },

    /* ===== المستوى الثاني: متوسط (200) ===== */
    {
      id: 'geography-m1',
      difficulty: 2,
      type: 'text',
      question: 'ما عاصمة كازاخستان؟',
      answer: 'أستانا'
    },
    {
      id: 'geography-m2',
      difficulty: 2,
      type: 'text',
      question: 'ما عاصمة أستراليا؟',
      answer: 'كانبرا'
    },
    {
      id: 'geography-m3',
      difficulty: 2,
      type: 'text',
      question: 'ما عاصمة نيجيريا؟',
      answer: 'أبوجا'
    },
    {
      id: 'geography-m4',
      difficulty: 2,
      type: 'text',
      question: 'ما أكبر جزيرة في العالم؟',
      answer: 'جرينلاند'
    },
    {
      id: 'geography-m5',
      difficulty: 2,
      type: 'text',
      question: 'ما أكبر جزيرة في البحر المتوسط؟',
      answer: 'جزيرة صقلية'
    },
    {
      id: 'geography-m6',
      difficulty: 2,
      type: 'text',
      question: 'ما النهر الذي يمر بمدينة لندن؟',
      answer: 'نهر التايمز'
    },
    {
      id: 'geography-m7',
      difficulty: 2,
      type: 'text',
      question: 'ما النهر الذي يمر بمدينة بغداد؟',
      answer: 'نهر دجلة'
    },
    {
      id: 'geography-m8',
      difficulty: 2,
      type: 'text',
      question: 'ما أعلى قمة في جبال الألب؟',
      answer: 'مونت بلانك'
    },
    {
      id: 'geography-m9',
      difficulty: 2,
      type: 'text',
      question: 'ما أكبر بحيرة في أفريقيا من حيث المساحة؟',
      answer: 'بحيرة فيكتوريا'
    },
    {
      id: 'geography-m10',
      difficulty: 2,
      type: 'text',
      question: 'ما اسم الرياح الحارة الجافة التي تهب على مصر في فصل الربيع؟',
      answer: 'رياح الخماسين'
    },
    {
      id: 'geography-m11',
      difficulty: 2,
      type: 'text',
      question: 'ما عاصمة تركيا؟',
      answer: 'أنقرة'
    },
    {
      id: 'geography-m12',
      difficulty: 2,
      type: 'text',
      question: 'ما النهر الذي يمر بمدينة روما عاصمة إيطاليا؟',
      answer: 'نهر التيبر'
    },
    {
      id: 'geography-m13',
      difficulty: 2,
      type: 'text',
      question: 'ما السلسلة الجبلية التي تُعدّ الحد التقليدي الفاصل بين أوروبا وآسيا؟',
      hint: 'تمتد من شمال روسيا نحو كازاخستان.',
      answer: 'جبال الأورال'
    },
    {
      id: 'geography-m14',
      difficulty: 2,
      type: 'text',
      question: 'ما ثاني أكبر جزيرة في العالم من حيث المساحة؟',
      hint: 'تقع شمال أستراليا وتتقاسمها إندونيسيا وبابوا غينيا الجديدة.',
      answer: 'جزيرة غينيا الجديدة'
    },

    /* ===== المستوى الثالث: صعب (300) ===== */
    {
      id: 'geography-h1',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم المضيق الذي يفصل بين قارتي آسيا وأمريكا الشمالية؟',
      hint: 'يفصل أقصى شرق روسيا عن ألاسكا.',
      answer: 'مضيق برينغ'
    },
    {
      id: 'geography-h2',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم المضيق الذي يربط الخليج العربي بخليج عُمان؟',
      answer: 'مضيق هرمز'
    },
    {
      id: 'geography-h3',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم المضيق الواقع عند المدخل الجنوبي للبحر الأحمر؟',
      answer: 'مضيق باب المندب'
    },
    {
      id: 'geography-h4',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم المضيق الذي يفصل جزيرة مدغشقر عن الساحل الأفريقي؟',
      answer: 'مضيق موزامبيق'
    },
    {
      id: 'geography-h5',
      difficulty: 3,
      type: 'text',
      question: 'ما النهر الذي يمر بمدينة دمشق؟',
      answer: 'نهر بردى'
    },
    {
      id: 'geography-h6',
      difficulty: 3,
      type: 'text',
      question: 'ما النهر الذي يمر بمدينة فلورنسا الإيطالية؟',
      answer: 'نهر أرنو'
    },
    {
      id: 'geography-h7',
      difficulty: 3,
      type: 'text',
      question: 'ما أعلى قمة في جبال الأطلس؟',
      answer: 'جبل توبقال'
    },
    {
      id: 'geography-h8',
      difficulty: 3,
      type: 'text',
      question: 'ما أكبر جزيرة في اليابان؟',
      answer: 'جزيرة هونشو'
    },
    {
      id: 'geography-h9',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم الصحراء الساحلية الممتدة على طول جنوب غرب أفريقيا؟',
      answer: 'صحراء ناميب'
    },
    {
      id: 'geography-h10',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم الجزيرة اليمنية الواقعة في المحيط الهندي قبالة القرن الأفريقي؟',
      answer: 'سقطرى'
    },
    {
      id: 'geography-h11',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم المضيق الذي يفصل جزيرة سومطرة عن شبه الجزيرة الماليزية؟',
      hint: 'أحد أهم الممرات الملاحية في جنوب شرق آسيا.',
      answer: 'مضيق ملقا'
    },
    {
      id: 'geography-h12',
      difficulty: 3,
      type: 'text',
      question: 'ما عاصمة مملكة بوتان؟',
      hint: 'دولة جبلية صغيرة في الهمالايا بين الصين والهند.',
      answer: 'تيمفو'
    },
    {
      id: 'geography-h13',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم الصحراء الممتدة بين شمال الصين ومنغوليا؟',
      answer: 'صحراء غوبي'
    },
    {
      id: 'geography-h14',
      difficulty: 3,
      type: 'text',
      question: 'ما النهر الذي يمر بمدينة فيينا عاصمة النمسا؟',
      answer: 'نهر الدانوب'
    }
  ]
});
