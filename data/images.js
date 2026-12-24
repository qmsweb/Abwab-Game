/* ============================================================
   باب: الصور (أمثال وألغاز بالإيموجي)
   ------------------------------------------------------------
   كل سؤال يحتوي مصفوفة images، وكل عنصر فيها إيموجي كبير يظهر
   كلوحة مصوّرة بدل ملف صورة: { emoji: "💧", alt: "قطرة ماء" }.
   المحرك يدعم أيضاً { src: "images/puzzles/x.jpg" } إن توفّرت صورة.
   difficulty: 1/2/3 يقابل 100/200/300 نقطة.
   ============================================================ */
window.JEEM_DOORS = window.JEEM_DOORS || [];

window.JEEM_DOORS.push({
  id: 'images',
  name: "الصور",
  desc: "مثل شعبي من الصور",
  icon: 'images',
  levels: [100, 200, 300],
  bank: [
    /* ===== المستوى الأول: سهل (100) ===== */
    {
      id: "images-e1",
      difficulty: 1,
      type: 'images',
      question: "ما المثل الشعبي الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🖐️", alt: "يد مفتوحة" },
        { emoji: "🤚", alt: "يد أخرى" }
      ],
      answer: "اليد الواحدة لا تصفق"
    },
    {
      id: "images-e2",
      difficulty: 1,
      type: 'images',
      question: "ما المثل الذي تجمعه الصورتان؟",
      images: [
        { emoji: "🐦", alt: "عصفور" },
        { emoji: "🐦🦜🕊️", alt: "عصافير متشابهة" }
      ],
      answer: "الطيور على أشكالها تقع"
    },
    {
      id: "images-e3",
      difficulty: 1,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🧍", alt: "بيت" },
        { emoji: "🏘️", alt: "جار بجانب البيت" }
      ],
      answer: "الجار قبل الدار"
    },
    {
      id: "images-e4",
      difficulty: 1,
      type: 'images',
      question: "ما الحكمة التي تدل عليها الصورتان؟",
      images: [
        { emoji: "💧", alt: "قطرة ماء" },
        { emoji: "🪨", alt: "صخرة" }
      ],
      answer: "قطرة الماء تحفر الصخر"
    },
    {
      id: "images-e5",
      difficulty: 1,
      type: 'images',
      question: "ما المثل الشعبي الذي تجمعه الصورتان؟",
      images: [
        { emoji: "🐦🤲", alt: "عصفور في اليد" },
        { emoji: "🌳🐦🐦", alt: "شجرة عليها عصافير" }
      ],
      answer: "عصفور في اليد خير من عشرة على الشجرة"
    },
    {
      id: "images-e6",
      difficulty: 1,
      type: 'images',
      question: "ما المثل الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "💪", alt: "شخص يعمل بجد" },
        { emoji: "💰", alt: "كنز" }
      ],
      answer: "من جدّ وجد"
    },
    {
      id: "images-e7",
      difficulty: 1,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "⏰", alt: "ساعة" },
        { emoji: "🪙", alt: "سبيكة ذهب" }
      ],
      answer: "الوقت من ذهب"
    },
    {
      id: "images-e8",
      difficulty: 1,
      type: 'images',
      question: "ما الحكمة التي تجمعها الصورتان؟",
      images: [
        { emoji: "📖", alt: "كتاب مفتوح" },
        { emoji: "💡", alt: "مصباح مضيء" }
      ],
      answer: "العلم نور"
    },
    {
      id: "images-e9",
      difficulty: 1,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "😰", alt: "شخص يمرّ بضيق" },
        { emoji: "🤝", alt: "صديق يمد يد العون" }
      ],
      answer: "الصديق وقت الضيق"
    },
    {
      id: "images-e10",
      difficulty: 1,
      type: 'images',
      question: "ما المثل الشعبي الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🤔", alt: "شخص يفكر" },
        { emoji: "☝️", alt: "إصبع يشير" }
      ],
      answer: "اللبيب بالإشارة يفهم"
    },
    {
      id: "images-e11",
      difficulty: 1,
      type: 'images',
      question: "ما الحكمة التي تجمعها الصورتان؟",
      images: [
        { emoji: "👪", alt: "عائلة" },
        { emoji: "🤲❤️", alt: "يد تقدم المعروف لقريب" }
      ],
      answer: "الأقربون أولى بالمعروف"
    },
    {
      id: "images-e12",
      difficulty: 1,
      type: 'images',
      question: "ما المثل الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🗣️", alt: "فم يتكلم" },
        { emoji: "🤏", alt: "سطران قصيران" }
      ],
      answer: "خير الكلام ما قلّ ودلّ"
    },
    {
      id: "images-e13",
      difficulty: 1,
      type: 'images',
      question: "ما القول المأثور الذي تجمعه الصور الثلاث؟",
      images: [
        { emoji: "👁️", alt: "عين" },
        { emoji: "🦷", alt: "سنّ" },
        { emoji: "⚖️", alt: "ميزان العدل" }
      ],
      answer: "العين بالعين والسن بالسن"
    },
    {
      id: "images-e14",
      difficulty: 1,
      type: 'images',
      question: "ما النصيحة التي تدل عليها الصورتان؟",
      images: [
        { emoji: "🛡️", alt: "درع يحمي" },
        { emoji: "💊", alt: "دواء" }
      ],
      answer: "الوقاية خير من العلاج"
    },
    /* ===== المستوى الثاني: متوسط (200) ===== */
    {
      id: "images-m1",
      difficulty: 2,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🐱", alt: "قطة" },
        { emoji: "🔔", alt: "جرس" }
      ],
      answer: "من يعلّق الجرس في رقبة القط؟"
    },
    {
      id: "images-m2",
      difficulty: 2,
      type: 'images',
      question: "ما المثل الشعبي الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🔑", alt: "مفتاح" },
        { emoji: "🚪", alt: "باب ينفتح" }
      ],
      answer: "الصبر مفتاح الفرج"
    },
    {
      id: "images-m3",
      difficulty: 2,
      type: 'images',
      question: "ما المثل الذي تجمعه الصور الثلاث؟",
      images: [
        { emoji: "⛰️", alt: "جبل" },
        { emoji: "⛰️", alt: "جبل آخر" },
        { emoji: "🤝", alt: "شخصان يتصافحان" }
      ],
      answer: "الجبل لا يلتقي بالجبل والإنسان يلتقي بالإنسان"
    },
    {
      id: "images-m4",
      difficulty: 2,
      type: 'images',
      question: "ما الحكمة التي تدل عليها الصورتان؟",
      images: [
        { emoji: "🧠", alt: "رأس يفكر" },
        { emoji: "🏋️", alt: "جسم رياضي" }
      ],
      answer: "العقل السليم في الجسم السليم"
    },
    {
      id: "images-m5",
      difficulty: 2,
      type: 'images',
      question: "ما النصيحة التي تجمعها الصورتان؟",
      images: [
        { emoji: "🥚🥚🥚", alt: "بيض" },
        { emoji: "🧺", alt: "سلة واحدة" }
      ],
      answer: "لا تضع كل بيضك في سلة واحدة"
    },
    {
      id: "images-m6",
      difficulty: 2,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🛣️", alt: "طريق طويل" },
        { emoji: "👣", alt: "أثر قدم" }
      ],
      answer: "من سار على الدرب وصل"
    },
    {
      id: "images-m7",
      difficulty: 2,
      type: 'images',
      question: "ما الحكمة التي يرمز إليها الميزان والسهم المتجاوز؟",
      images: [
        { emoji: "⚖️", alt: "ميزان" },
        { emoji: "🔃", alt: "سهم يتجاوز الحد" }
      ],
      answer: "كل شيء إذا زاد عن حده انقلب إلى ضده"
    },
    {
      id: "images-m8",
      difficulty: 2,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🙈", alt: "وجه بلا حياء" },
        { emoji: "🧍", alt: "شخص يفعل ما يريد" }
      ],
      answer: "إذا لم تستحِ فاصنع ما شئت"
    },
    {
      id: "images-m9",
      difficulty: 2,
      type: 'images',
      question: "ما القول المأثور الذي تجمعه الصورتان؟",
      images: [
        { emoji: "✨", alt: "بريق" },
        { emoji: "🪨", alt: "حجر رمادي" }
      ],
      answer: "ليس كل ما يلمع ذهبًا"
    },
    {
      id: "images-m10",
      difficulty: 2,
      type: 'images',
      question: "ما المثل الشعبي الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "👦", alt: "طفل يقلّد أباه" },
        { emoji: "👴", alt: "رجل عجوز يفعل الشيء نفسه" }
      ],
      answer: "من شبّ على شيء شاب عليه"
    },
    {
      id: "images-m11",
      difficulty: 2,
      type: 'images',
      question: "ما الحكمة التي تدل عليها الصورتان؟",
      images: [
        { emoji: "🐍", alt: "جحر" },
        { emoji: "🕳️", alt: "أفعى" }
      ],
      answer: "لا يُلدغ المؤمن من جحر مرتين"
    },
    {
      id: "images-m12",
      difficulty: 2,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🐎", alt: "حصان يجري" },
        { emoji: "🤕", alt: "حصان يتعثر" }
      ],
      answer: "لكل جواد كبوة"
    },
    {
      id: "images-m13",
      difficulty: 2,
      type: 'images',
      question: "ما الحكمة التي تجمعها الصور الثلاث؟",
      images: [
        { emoji: "🧒", alt: "طفل صغير" },
        { emoji: "✍️", alt: "يد تنقش" },
        { emoji: "🪨", alt: "حجر" }
      ],
      answer: "العلم في الصغر كالنقش على الحجر"
    },
    {
      id: "images-m14",
      difficulty: 2,
      type: 'images',
      question: "ما المثل الشعبي الذي يربط بين الصورتين؟",
      images: [
        { emoji: "🦵", alt: "ساق ممدودة" },
        { emoji: "🛏️", alt: "لحاف على سرير" }
      ],
      answer: "لا تمدن رجلك إلا على قدر لحافك"
    },
    /* ===== المستوى الثالث: صعب (300) ===== */
    {
      id: "images-h1",
      difficulty: 3,
      type: 'images',
      question: "ما القول الذي يربط بين بداية الطريق ونهايته؟",
      images: [
        { emoji: "🛠️", alt: "بداية طريق" },
        { emoji: "🏁", alt: "خاتمة ملف" }
      ],
      answer: "الأعمال بخواتيمها"
    },
    {
      id: "images-h2",
      difficulty: 3,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🌙✨", alt: "نجوم الليل" },
        { emoji: "🕯️", alt: "سراج مضيء" }
      ],
      answer: "من طلب العلا سهر الليالي"
    },
    {
      id: "images-h3",
      difficulty: 3,
      type: 'images',
      question: "ما الحكمة التي تجمعها الريح والشراع؟",
      images: [
        { emoji: "🌬️", alt: "ريح تهب" },
        { emoji: "⛵", alt: "شراع سفينة" }
      ],
      answer: "إذا هبت رياحك فاغتنمها"
    },
    {
      id: "images-h4",
      difficulty: 3,
      type: 'images',
      question: "ما المثل الشعبي الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🌾", alt: "قشة" },
        { emoji: "🐫", alt: "جمل" }
      ],
      answer: "القشة التي قصمت ظهر البعير"
    },
    {
      id: "images-h5",
      difficulty: 3,
      type: 'images',
      question: "ما الحكمة التي تدل عليها الصورتان؟",
      images: [
        { emoji: "⛈️", alt: "عاصفة ومطر" },
        { emoji: "🌱", alt: "نبات ينمو بعد المطر" }
      ],
      answer: "رب ضارة نافعة"
    },
    {
      id: "images-h6",
      difficulty: 3,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "💰🫳", alt: "يد تمسك بالمال" },
        { emoji: "🕳️", alt: "كيس فارغ" }
      ],
      answer: "الطمع يقلّ ما جمع"
    },
    {
      id: "images-h7",
      difficulty: 3,
      type: 'images',
      question: "ما الحكمة التي يرمز إليها المنبر والورقة؟",
      images: [
        { emoji: "🎤", alt: "منبر" },
        { emoji: "📜", alt: "ورقة مكتوبة" }
      ],
      answer: "لكل مقام مقال"
    },
    {
      id: "images-h8",
      difficulty: 3,
      type: 'images',
      question: "ما المثل الشعبي الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "⏱️", alt: "ساعة تدور بسرعة" },
        { emoji: "😞", alt: "شخص نادم" }
      ],
      answer: "في العجلة الندامة"
    },
    {
      id: "images-h9",
      difficulty: 3,
      type: 'images',
      question: "ما الحكمة التي تجمعها الصورتان؟",
      images: [
        { emoji: "👥", alt: "وجوه كثيرة" },
        { emoji: "😔", alt: "شخص مهموم" }
      ],
      answer: "رضا الناس غاية لا تُدرك"
    },
    {
      id: "images-h10",
      difficulty: 3,
      type: 'images',
      question: "ما القول المأثور الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "🌟", alt: "شخص ينظر إلى نجمة" },
        { emoji: "🤲", alt: "يد تمدّ إلى بعيد" }
      ],
      answer: "ما كل ما يتمنى المرء يدركه"
    },
    {
      id: "images-h11",
      difficulty: 3,
      type: 'images',
      question: "ما المثل الشعبي الذي تدل عليه الصورتان؟",
      images: [
        { emoji: "👀", alt: "شخص يراقب من خلف باب" },
        { emoji: "😩", alt: "وجه مهموم" }
      ],
      answer: "من راقب الناس مات همًّا"
    },
    {
      id: "images-h12",
      difficulty: 3,
      type: 'images',
      question: "ما الحكمة التي تدل عليها الصورتان؟",
      images: [
        { emoji: "🗣️", alt: "شخص ينصح آخر" },
        { emoji: "🙊", alt: "شخص يفعل ما نُهي عنه" }
      ],
      answer: "لا تنهَ عن خلق وتأتي مثله"
    },
    {
      id: "images-h13",
      difficulty: 3,
      type: 'images',
      question: "ما الحكمة التي يرمز إليها المعدنان؟",
      images: [
        { emoji: "🗣️🥈", alt: "كلام بقيمة الفضة" },
        { emoji: "🤐🥇", alt: "سكوت بقيمة الذهب" }
      ],
      answer: "إذا كان الكلام من فضة فالسكوت من ذهب"
    },
    {
      id: "images-h14",
      difficulty: 3,
      type: 'images',
      question: "ما الحكمة التي تدل عليها الصورتان؟",
      images: [
        { emoji: "🧗", alt: "شخص يتسلق جبلاً" },
        { emoji: "🕳️", alt: "حفرة في الأرض" }
      ],
      answer: "ومن يتهيب صعود الجبال يعش أبد الدهر بين الحفر"
    }
  ]
});
