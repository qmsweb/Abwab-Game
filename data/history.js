/* ============================================================
   باب: التاريخ
   ------------------------------------------------------------
   «bank» هو بنك أسئلة الباب، ويحتوي أسئلة أكثر من أزرار اللوحة.
   المحرك يوزّع تلقائيًا سؤالين لكل مستوى (واحد لكل فريق):
     difficulty: 1  → المستوى 100 نقطة (سهل)
     difficulty: 2  → المستوى 200 نقطة (متوسط)
     difficulty: 3  → المستوى 300 نقطة (صعب)
   كل سؤال يحتاج: id فريد، question، answer، ودائمًا difficulty.
   تنويع الموضوعات: التاريخ الإسلامي، والعربي، والعُماني،
   والعالمي، والحضارات القديمة.
   ============================================================ */
window.JEEM_DOORS = window.JEEM_DOORS || [];

window.JEEM_DOORS.push({
  id: 'history',
  name: 'التاريخ',
  desc: 'أحداث وحضارات وشخصيات',
  icon: 'history',
  levels: [100, 200, 300],
  bank: [
    /* ===== المستوى الأول: سهل (100) ===== */
    {
      id: 'history-e1',
      difficulty: 1,
      type: 'text',
      question: 'في أي مدينة يقع المسجد الأقصى المبارك؟',
      answer: 'القدس'
    },
    {
      id: 'history-e2',
      difficulty: 1,
      type: 'text',
      question: 'في أي عام ميلادي بدأت الحرب العالمية الأولى؟',
      answer: 'عام 1914'
    },
    {
      id: 'history-e3',
      difficulty: 1,
      type: 'text',
      question: 'من القائد المسلم الذي فتح مصر في عهد عمر بن الخطاب؟',
      answer: 'عمرو بن العاص'
    },
    {
      id: 'history-e4',
      difficulty: 1,
      type: 'text',
      question: 'ما الحضارة القديمة التي شيّدت الأهرامات في الجيزة؟',
      answer: 'الحضارة المصرية القديمة',
      hint: 'حضارة قامت على ضفاف نهر النيل.'
    },
    {
      id: 'history-e5',
      difficulty: 1,
      type: 'text',
      question: 'من أول خليفة للمسلمين بعد وفاة النبي محمد ﷺ؟',
      answer: 'أبو بكر الصديق'
    },
    {
      id: 'history-e6',
      difficulty: 1,
      type: 'text',
      question: 'في أي عام ميلادي انتهت الحرب العالمية الثانية؟',
      answer: 'عام 1945'
    },
    {
      id: 'history-e7',
      difficulty: 1,
      type: 'text',
      question: 'ما الأسرة التي تحكم سلطنة عُمان منذ القرن الثامن عشر الميلادي؟',
      answer: 'آل بو سعيد'
    },
    {
      id: 'history-e8',
      difficulty: 1,
      type: 'text',
      question: 'في أي مدينة يقع برج إيفل؟',
      answer: 'باريس'
    },
    {
      id: 'history-e9',
      difficulty: 1,
      type: 'text',
      question: 'إلى أي مدينة هاجر النبي محمد ﷺ من مكة؟',
      answer: 'المدينة المنورة'
    },
    {
      id: 'history-e10',
      difficulty: 1,
      type: 'text',
      question: 'من القائد الفرنسي الذي مُني بالهزيمة النهائية في معركة واترلو؟',
      answer: 'نابليون بونابرت'
    },

    /* ===== المستوى الثاني: متوسط (200) ===== */
    {
      id: 'history-m1',
      difficulty: 2,
      type: 'text',
      question: 'في أي عام ميلادي بدأ الفتح الإسلامي للأندلس؟',
      answer: 'عام 711',
      hint: 'بدأ في عهد الخليفة الأموي الوليد بن عبد الملك.'
    },
    {
      id: 'history-m2',
      difficulty: 2,
      type: 'text',
      question: 'في أي عام ميلادي سقطت بغداد على يد المغول بقيادة هولاكو؟',
      answer: 'عام 1258'
    },
    {
      id: 'history-m3',
      difficulty: 2,
      type: 'text',
      question: 'من الخليفة العباسي الذي أمر ببناء مدينة بغداد؟',
      answer: 'أبو جعفر المنصور'
    },
    {
      id: 'history-m4',
      difficulty: 2,
      type: 'text',
      question: 'في أي عام ميلادي وقعت معركة حطين؟',
      answer: 'عام 1187',
      hint: 'انتهت بتحرير القدس من الصليبيين.'
    },
    {
      id: 'history-m5',
      difficulty: 2,
      type: 'text',
      question: 'ما اسم المعركة التي انتصر فيها المسلمون على المغول عام 1260م؟',
      answer: 'معركة عين جالوت'
    },
    {
      id: 'history-m6',
      difficulty: 2,
      type: 'text',
      question: 'من الشاعر الجاهلي صاحب المعلقة التي مطلعها: «قفا نبك من ذكرى حبيب ومنزل»؟',
      answer: 'امرؤ القيس'
    },
    {
      id: 'history-m7',
      difficulty: 2,
      type: 'text',
      question: 'من القائد الذي أسّس مدينة القيروان في إفريقية (تونس)؟',
      answer: 'عقبة بن نافع',
      hint: 'كان واليًا على إفريقية في العهد الأموي.'
    },
    {
      id: 'history-m8',
      difficulty: 2,
      type: 'text',
      question: 'في أي عام ميلادي استعاد العُمانيون مسقط من البرتغاليين نهائيًا؟',
      answer: 'عام 1650',
      hint: 'كان ذلك في عهد دولة اليعاربة.'
    },
    {
      id: 'history-m9',
      difficulty: 2,
      type: 'text',
      question: 'ما الحضارة القديمة التي اخترعت الكتابة المسمارية؟',
      answer: 'الحضارة السومرية'
    },
    {
      id: 'history-m10',
      difficulty: 2,
      type: 'text',
      question: 'في أي عام ميلادي وقعت الثورة الفرنسية؟',
      answer: 'عام 1789'
    },

    /* ===== المستوى الثالث: صعب (300) ===== */
    {
      id: 'history-h1',
      difficulty: 3,
      type: 'text',
      question: 'في أي عام ميلادي أعلن عبد الرحمن الثالث نفسه خليفةً في قرطبة؟',
      answer: 'عام 929',
      hint: 'أسّس بذلك خلافة قرطبة الأموية.'
    },
    {
      id: 'history-h2',
      difficulty: 3,
      type: 'text',
      question: 'ما اسم المعركة التي وُصفت في العصر الراشدي بأنها «فتح الفتوح»؟',
      answer: 'معركة نهاوند'
    },
    {
      id: 'history-h3',
      difficulty: 3,
      type: 'text',
      question: 'من السلطان العثماني الذي فتح القسطنطينية عام 1453م؟',
      answer: 'محمد الثاني (الفاتح)'
    },
    {
      id: 'history-h4',
      difficulty: 3,
      type: 'text',
      question: 'في أي عام ميلادي وقعت معركة الزلاقة التي انتصر فيها يوسف بن تاشفين على ألفونسو السادس؟',
      answer: 'عام 1086'
    },
    {
      id: 'history-h5',
      difficulty: 3,
      type: 'text',
      question: 'من القائد المسلم الذي فتح بلاد السند في العصر الأموي؟',
      answer: 'محمد بن القاسم الثقفي'
    },
    {
      id: 'history-h6',
      difficulty: 3,
      type: 'text',
      question: 'ما المملكة العربية القديمة التي كانت عاصمتها البتراء؟',
      answer: 'مملكة الأنباط'
    },
    {
      id: 'history-h7',
      difficulty: 3,
      type: 'text',
      question: 'من مؤسس الدولة الفاطمية؟',
      answer: 'عبيد الله المهدي'
    },
    {
      id: 'history-h8',
      difficulty: 3,
      type: 'text',
      question: 'في أي عام ميلادي سقطت غرناطة آخر معاقل المسلمين في الأندلس؟',
      answer: 'عام 1492'
    },
    {
      id: 'history-h9',
      difficulty: 3,
      type: 'text',
      question: 'ما المعاهدة التي قسّمت الأراضي المكتشفة حديثًا بين إسبانيا والبرتغال عام 1494م؟',
      answer: 'معاهدة تورديسياس'
    },
    {
      id: 'history-h10',
      difficulty: 3,
      type: 'text',
      question: 'من القائد القرطاجي الذي عبر جبال الألب وانتصر على الرومان في معركة كانّي؟',
      answer: 'حنبعل'
    }
  ]
});
