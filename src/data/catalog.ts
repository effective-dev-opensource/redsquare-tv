export type CategoryId = "engineering" | "space" | "science" | "films";
export type AudioLanguage = "ru" | "en" | "unknown";

export interface Category {
  id: CategoryId;
  nameRu: string;
  descriptionRu: string;
}

export interface Collection {
  slug: string;
  titleRu: string;
  descriptionRu: string;
  videoIds: string[];
}

export interface Video {
  id: string;
  provider: "youtube";
  videoId: string;
  originalTitle: string;
  titleRu: string;
  channel: string;
  category: CategoryId;
  tags: string[];
  summaryRu: string;
  whyRu: string;
  prerequisitesRu?: string;
  audioLanguage: AudioLanguage;
  audioNoteRu?: string;
  subtitles: {
    status: "verified" | "unknown";
    languages: string[];
    evidenceUrl?: string;
    noteRu?: string;
  };
  durationSeconds?: number;
  sourceUrl: string;
  provenance: {
    origin: "hackertube" | "manual";
    evidenceUrls: string[];
    checkedAt: string;
    notes: string;
  };
  availability: {
    status: "playback-verified" | "metadata-only" | "unavailable";
    checkedAt: string;
    evidence: string;
  };
}

export const categories: Category[] = [
  { id: "engineering", nameRu: "Программная инженерия", descriptionRu: "Программная инженерия: архитектура, отказоустойчивые системы и устройство программ." },
  { id: "space", nameRu: "Космос", descriptionRu: "Космические аппараты, далёкие миры и способы узнать о них больше." },
  { id: "science", nameRu: "Хардкорный научпоп", descriptionRu: "Математика и физика с объяснениями, для которых стоит выделить время." },
  { id: "films", nameRu: "Фильмы про IT", descriptionRu: "Официальные документальные фильмы об исследованиях и людях, которые их делают." },
];

export const videos: Video[] = [
  {
    "id": "simple-made-easy",
    "provider": "youtube",
    "videoId": "SxdOUGdseq4",
    "originalTitle": "\"Simple Made Easy\" - Rich Hickey (2011)",
    "channel": "Strange Loop Conference",
    "category": "engineering",
    "titleRu": "Простота не равна удобству",
    "tags": [
      "простота",
      "архитектура",
      "зависимости",
      "rich hickey",
      "simplicity",
      "complecting",
      "clojure",
      "software design",
      "strange loop"
    ],
    "summaryRu": "Рич Хикки разделяет простоту устройства и привычность инструмента. На примерах программных конструкций он показывает, как переплетение зависимостей усложняет систему.",
    "whyRu": "Помогает обсуждать связность и сложность кода без споров о любимом языке.",
    "prerequisitesRu": "Полезен опыт чтения и проектирования программ.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "nl-NL",
        "en",
        "fr-FR",
        "hi",
        "id",
        "it",
        "ja",
        "ko",
        "ml",
        "pl",
        "pt-BR",
        "ru",
        "es-US",
        "ta"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=SxdOUGdseq4",
      "noteRu": "Дорожки без отметки автогенерации: en, ko, ru. Автоматические субтитры: nl-NL, en, fr-FR, hi, id, it, ja, ml, pl, pt-BR, es-US, ta. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 3698,
    "sourceUrl": "https://www.youtube.com/watch?v=SxdOUGdseq4",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://www.thestrangeloop.com/2011/simple-made-easy.html"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary conference page embeds this exact YouTube ID and describes the session. The runtime seen in a different video’s recommendation sidebar is not accepted as evidence for this upload. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "soul-of-erlang-elixir",
    "provider": "youtube",
    "videoId": "JvBT4XBdoUE",
    "originalTitle": "The Soul of Erlang and Elixir • Sasa Juric • GOTO 2019",
    "channel": "GOTO Conferences",
    "category": "engineering",
    "titleRu": "Почему Erlang и Elixir переживают сбои",
    "tags": [
      "отказоустойчивость",
      "процессы",
      "серверная разработка",
      "elixir",
      "erlang",
      "beam",
      "fault tolerance",
      "supervision trees",
      "actor model"
    ],
    "summaryRu": "Саша Юрич объясняет конкурентную модель BEAM: изолированные процессы и деревья супервизоров позволяют серверу продолжать работу после локального сбоя.",
    "whyRu": "В докладе видны конкретные механизмы отказоустойчивости; синтаксис языка остаётся на втором плане.",
    "prerequisitesRu": "Желателен опыт серверной разработки. Знать Erlang или Elixir заранее не нужно.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en",
        "es"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=JvBT4XBdoUE",
      "noteRu": "Дорожки без отметки автогенерации: en, es."
    },
    "durationSeconds": 2522,
    "sourceUrl": "https://www.youtube.com/watch?v=JvBT4XBdoUE",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://gotochgo.com/2019/sessions/712/the-soul-of-erlang-and-elixir"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary organizer page embeds this exact ID. Its 15:10–16:00 schedule slot is not a measured video duration. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "building-micrograd",
    "provider": "youtube",
    "videoId": "VMj-3S1tku0",
    "originalTitle": "The spelled-out intro to neural networks and backpropagation: building micrograd",
    "channel": "Andrej Karpathy",
    "category": "engineering",
    "titleRu": "Нейросеть с нуля: собираем micrograd",
    "tags": [
      "нейросети",
      "градиенты",
      "обучение",
      "micrograd",
      "autograd",
      "backpropagation",
      "neural networks",
      "python",
      "andrej karpathy"
    ],
    "summaryRu": "Андрей Карпати пишет на Python небольшой движок автоматического дифференцирования и разбирает обратное распространение ошибки на работающем коде.",
    "whyRu": "После самостоятельного повторения легче понять, откуда берутся градиенты и что проверять, если обучение не работает.",
    "prerequisitesRu": "Нужны основы Python и представление о производной.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=VMj-3S1tku0",
      "noteRu": "Автоматические субтитры: en. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 8752,
    "sourceUrl": "https://www.youtube.com/watch?v=VMj-3S1tku0",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://karpathy.ai/zero-to-hero.html"
      ],
      "checkedAt": "2026-11-06",
      "notes": "The author links this exact upload. Direct YouTube playback resolved the earlier indexed availability uncertainty; exact duration and tracks use the intake observation. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "apollo-guidance-light-years",
    "provider": "youtube",
    "videoId": "B1J2RMorJXM",
    "originalTitle": "Light Years Ahead | The 1969 Apollo Guidance Computer",
    "channel": "TNMoC",
    "category": "space",
    "titleRu": "Бортовой компьютер «Аполлона»: решения 1969 года",
    "tags": [
      "космические аппараты",
      "надёжность",
      "история вычислений",
      "apollo 11",
      "agc",
      "1202 alarm",
      "spaceflight software",
      "computer history"
    ],
    "summaryRu": "Роберт Уиллс рассказывает об Apollo Guidance Computer и посадке «Аполлона-11», включая программные тревоги и перезапуск вычислений.",
    "whyRu": "История полёта даёт конкретный пример того, как программная архитектура помогает справиться с перегрузкой.",
    "prerequisitesRu": "Пригодятся базовые представления об архитектуре компьютера и операционных системах.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "bn",
        "nl-NL",
        "en",
        "fr-FR",
        "de-DE",
        "iw",
        "hi",
        "id",
        "it",
        "pt-BR",
        "pa",
        "es-US",
        "uk"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=B1J2RMorJXM",
      "noteRu": "Автоматические субтитры: bn, nl-NL, en, fr-FR, de-DE, iw, hi, id, it, pt-BR, pa, es-US, uk. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 4882,
    "sourceUrl": "https://www.youtube.com/watch?v=B1J2RMorJXM",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://ecolloq.gsfc.nasa.gov/archive/2021-Spring-Summer/announce.wills.html"
      ],
      "checkedAt": "2026-11-06",
      "notes": "NASA corroborates the speaker and session subject but does not establish that its 2021 event is the exact TNMoC upload. Do not borrow a duration or language label from a different delivery. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "ultimate-apollo-guidance",
    "provider": "youtube",
    "videoId": "xx7Lfh5SKUQ",
    "originalTitle": "34C3 -  The Ultimate Apollo Guidance Computer Talk",
    "channel": "media.ccc.de",
    "category": "space",
    "titleRu": "Подробный разбор компьютера «Аполлона»",
    "tags": [
      "архитектура компьютеров",
      "полётные программы",
      "agc",
      "computer architecture",
      "apollo",
      "operating systems",
      "chaos communication congress"
    ],
    "summaryRu": "Михаэль Штайль и Кристиан Хессманн разбирают аппаратную часть, операционную систему и полётные программы Apollo Guidance Computer.",
    "whyRu": "Доклад связывает ограничения оборудования с устройством программ, от которых зависел реальный полёт.",
    "prerequisitesRu": "Нужны основы архитектуры компьютеров и терминология операционных систем.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=xx7Lfh5SKUQ",
      "noteRu": "Автоматические субтитры: en. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 3701,
    "sourceUrl": "https://www.youtube.com/watch?v=xx7Lfh5SKUQ",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://media.ccc.de/v/34c3-9064-the_ultimate_apollo_guidance_computer_talk"
      ],
      "checkedAt": "2026-11-06",
      "notes": "The official CCC release provides English audio, complete external English SRT captions and PT3701S duration. These are release-level facts, not proof of the exact YouTube upload length or caption menu. This is a different talk from Robert Wills’s presentation, but the seed should not overconcentrate on Apollo. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "solar-gravitational-lens",
    "provider": "youtube",
    "videoId": "NQFqDKRAROI",
    "originalTitle": "The Solar Gravitational Lens will Map Exoplanets. Seriously.",
    "channel": "Launch Pad Astronomy",
    "category": "space",
    "titleRu": "Солнце как телескоп для экзопланет",
    "tags": [
      "экзопланеты",
      "гравитационная линза",
      "проектирование миссий",
      "exoplanet imaging",
      "gravitational lensing",
      "solar sails",
      "nasa jpl",
      "space telescope"
    ],
    "summaryRu": "Launch Pad Astronomy объясняет проект миссии, которая использовала бы гравитационное линзирование Солнца для восстановления изображения экзопланеты. Это предложение, а не уже полученная карта поверхности.",
    "whyRu": "Хороший повод разобраться, как физический эффект превращают в требования к космической миссии.",
    "prerequisitesRu": "Достаточно школьных представлений о свете, гравитации и расстояниях в космосе.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "nl-NL",
        "en",
        "fr-FR",
        "de-DE",
        "hi",
        "ja",
        "ml",
        "es",
        "es-US",
        "uk"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=NQFqDKRAROI",
      "noteRu": "Дорожки без отметки автогенерации: en, es. Автоматические субтитры: nl-NL, en, fr-FR, de-DE, hi, ja, ml, es-US, uk. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 1412,
    "sourceUrl": "https://www.youtube.com/watch?v=NQFqDKRAROI",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://www.youtube.com/watch?v=NQFqDKRAROI"
      ],
      "checkedAt": "2026-11-06",
      "notes": "The HackerTube export supplies intake metadata; direct YouTube checks confirm the exact upload. The mission is a proposal, not a completed exoplanet-surface observation. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "quantum-conspiracy",
    "provider": "youtube",
    "videoId": "dEaecUuEqfc",
    "originalTitle": "The Quantum Conspiracy: What Popularizers of QM Don't Want You to Know",
    "channel": "Google TechTalks",
    "category": "science",
    "titleRu": "Квантовое измерение через запутанность",
    "tags": [
      "квантовая механика",
      "измерение",
      "интерпретации",
      "quantum mechanics",
      "entanglement",
      "measurement",
      "copenhagen interpretation",
      "quantum eraser"
    ],
    "summaryRu": "Рон Гаррет предлагает объяснение квантового измерения через запутанность и обсуждает квантовый ластик. Это интерпретационная позиция автора, а не окончательное решение споров о квантовой механике.",
    "whyRu": "Подходит для вдумчивого сопоставления объяснений; провокационный оригинальный заголовок не заменяет аргументы.",
    "prerequisitesRu": "Пригодятся линейная алгебра и основы вероятности.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=dEaecUuEqfc",
      "noteRu": "Дорожки без отметки автогенерации: en. Автоматические субтитры: en. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 3823,
    "sourceUrl": "https://www.youtube.com/watch?v=dEaecUuEqfc",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://www.youtube.com/watch?v=dEaecUuEqfc"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Editorial caution: this is a speaker’s interpretive argument, not a declaration that one quantum interpretation is settled consensus. Its provocative title does not establish misinformation or scientific authority. Keep secondary to the less interpretive Microsoft session pending subject review. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "quantum-computing-for-cs",
    "provider": "youtube",
    "videoId": "F_Riqjdh2oM",
    "originalTitle": "Quantum Computing for Computer Scientists",
    "channel": "Microsoft Research",
    "category": "science",
    "titleRu": "Квантовые вычисления для программистов",
    "tags": [
      "кубиты",
      "квантовые вычисления",
      "линейная алгебра",
      "qubits",
      "linear algebra",
      "deutsch oracle",
      "quantum gates",
      "entanglement",
      "q#"
    ],
    "summaryRu": "Эндрю Хелвер объясняет кубиты, квантовые вентили и задачу Дойча через матрицы, затем переходит к запутанности и примерам на Q#.",
    "whyRu": "Лекция позволяет проследить вычисления, не подменяя их одними бытовыми аналогиями.",
    "prerequisitesRu": "Нужно уверенно работать с векторами, матрицами и умножением матриц. Предварительные знания квантовых вычислений не требуются.",
    "audioLanguage": "en",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=F_Riqjdh2oM",
      "noteRu": "Дорожки без отметки автогенерации: en. Автоматические субтитры: en. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 5302,
    "sourceUrl": "https://www.youtube.com/watch?v=F_Riqjdh2oM",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://hackertube.org/download/videos.jsonl",
        "https://www.microsoft.com/en-us/research/video/quantum-computing-computer-scientists/"
      ],
      "checkedAt": "2026-11-06",
      "notes": "The publisher embeds this exact ID. Observed YouTube metadata confirms 5302 seconds; recommendation-side durations are not used. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "universe-shape",
    "provider": "youtube",
    "videoId": "L-FxPKegZss",
    "originalTitle": "КАКОЙ ФОРМЫ И РАЗМЕРА ВСЕЛЕННАЯ? И ЧТО ЗА ЕЁ ГРАНИЦАМИ? Владимир Сурдин",
    "titleRu": "Форма и границы Вселенной",
    "channel": "Неземной подкаст Владимира Сурдина",
    "category": "space",
    "tags": [
      "космология",
      "геометрия",
      "Владимир Сурдин",
      "Вселенная"
    ],
    "summaryRu": "Владимир Сурдин обсуждает форму и размеры Вселенной, а также смысл вопроса о том, что находится за её границами.",
    "whyRu": "Разговор помогает отделить наблюдаемую область космоса от предположений о Вселенной целиком.",
    "prerequisitesRu": "Достаточно школьных представлений о пространстве и свете.",
    "audioLanguage": "ru",
    "audioNoteRu": "Оригинал на русском. YouTube может включить английскую автодублированную дорожку: выберите «Настройки → Звуковая дорожка → Русский (оригинал)».",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en-US",
        "ru"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=L-FxPKegZss",
      "noteRu": "Автоматические субтитры: en-US, ru. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 4406,
    "sourceUrl": "https://www.youtube.com/watch?v=L-FxPKegZss",
    "provenance": {
      "origin": "manual",
      "evidenceUrls": [
        "http://lnfm1.sai.msu.ru/~surdin/general_rep.htm",
        "https://www.youtube.com/watch?v=L-FxPKegZss"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary source links this exact YouTube ID and identifies the subject. Exact duration and caption tracks come from the observed YouTube upload, not the rounded bibliography runtime. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "return-to-moon",
    "provider": "youtube",
    "videoId": "PHCcH0JwxAU",
    "originalTitle": "ЛЮДИ ВЕРНУТСЯ НА ЛУНУ? ТРУДНОСТИ И ПРОБЛЕМЫ. Владимир Сурдин и Александр Хохлов",
    "titleRu": "Что мешает вернуться на Луну",
    "channel": "Неземной подкаст Владимира Сурдина",
    "category": "space",
    "tags": [
      "Луна",
      "пилотируемые полёты",
      "Владимир Сурдин",
      "Александр Хохлов"
    ],
    "summaryRu": "Владимир Сурдин и Александр Хохлов обсуждают трудности возвращения людей на Луну и задачи, которые стоят перед пилотируемыми миссиями.",
    "whyRu": "Полезный противовес обещаниям скорого освоения космоса: в центре внимания технические ограничения и организация полёта.",
    "prerequisitesRu": "Специальная подготовка не нужна.",
    "audioLanguage": "ru",
    "audioNoteRu": "Оригинал на русском. YouTube может включить английскую автодублированную дорожку: выберите «Настройки → Звуковая дорожка → Русский (оригинал)».",
    "subtitles": {
      "status": "verified",
      "languages": [
        "ru"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=PHCcH0JwxAU",
      "noteRu": "Автоматические субтитры: ru. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 5053,
    "sourceUrl": "https://www.youtube.com/watch?v=PHCcH0JwxAU",
    "provenance": {
      "origin": "manual",
      "evidenceUrls": [
        "http://lnfm1.sai.msu.ru/~surdin/general_rep.htm",
        "https://www.youtube.com/watch?v=PHCcH0JwxAU"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary source links this exact YouTube ID and identifies the subject. Exact duration and caption tracks come from the observed YouTube upload, not the rounded bibliography runtime. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "exoplanet-life",
    "provider": "youtube",
    "videoId": "Y84o6Vbmj2g",
    "originalTitle": "КАК ИЩУТ ЖИЗНЬ НА ЭКЗОПЛАНЕТАХ. K2-18b И ДРУГИЕ. Владимир Сурдин и Дмитрий Бисикало",
    "titleRu": "Как ищут жизнь на экзопланетах",
    "channel": "Неземной подкаст Владимира Сурдина",
    "category": "space",
    "tags": [
      "экзопланеты",
      "астробиология",
      "K2-18b",
      "Владимир Сурдин",
      "Дмитрий Бисикало"
    ],
    "summaryRu": "Владимир Сурдин и Дмитрий Бисикало обсуждают поиск признаков жизни на экзопланетах, в том числе на K2-18b.",
    "whyRu": "Помогает внимательнее читать новости: возможный признак жизни ещё не означает обнаруженный организм.",
    "prerequisitesRu": "Полезно представлять, что такое спектр света и атмосфера планеты.",
    "audioLanguage": "ru",
    "audioNoteRu": "Оригинал на русском. YouTube может включить английскую автодублированную дорожку: выберите «Настройки → Звуковая дорожка → Русский (оригинал)».",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en-US",
        "ru"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=Y84o6Vbmj2g",
      "noteRu": "Автоматические субтитры: en-US, ru. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 4364,
    "sourceUrl": "https://www.youtube.com/watch?v=Y84o6Vbmj2g",
    "provenance": {
      "origin": "manual",
      "evidenceUrls": [
        "http://lnfm1.sai.msu.ru/~surdin/general_rep.htm",
        "https://www.youtube.com/watch?v=Y84o6Vbmj2g"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary source links this exact YouTube ID and identifies the subject. Exact duration and caption tracks come from the observed YouTube upload, not the rounded bibliography runtime. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "poincare-perelman",
    "provider": "youtube",
    "videoId": "QwSWy9TsbRA",
    "originalTitle": "Теорема Пуанкаре-Перельмана простыми словами – математик Алексей Савватеев | Научпоп",
    "titleRu": "Теорема Пуанкаре–Перельмана простыми словами",
    "channel": "НаукаPRO",
    "category": "science",
    "tags": [
      "математика",
      "топология",
      "Алексей Савватеев",
      "геометрия",
      "Пуанкаре",
      "Перельман"
    ],
    "summaryRu": "Алексей Савватеев объясняет формулировку теоремы Пуанкаре–Перельмана через наглядные образы и рассказывает, чем трёхмерная сфера связана с привычным пространством.",
    "whyRu": "Знакомит с содержанием знаменитой задачи, не выдавая популярное объяснение за полное доказательство.",
    "prerequisitesRu": "Пригодятся школьная геометрия и готовность представлять объекты за пределами трёх измерений.",
    "audioLanguage": "ru",
    "subtitles": {
      "status": "verified",
      "languages": [
        "ru"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=QwSWy9TsbRA",
      "noteRu": "Автоматические субтитры: ru. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 879,
    "sourceUrl": "https://www.youtube.com/watch?v=QwSWy9TsbRA",
    "provenance": {
      "origin": "manual",
      "evidenceUrls": [
        "https://elementy.ru/video/774/Teorema_PuankarePerelmana_prostymi_slovami",
        "https://www.youtube.com/watch?v=QwSWy9TsbRA"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary source links this exact YouTube ID and identifies the subject. Exact duration and caption tracks come from the observed YouTube upload, not the rounded bibliography runtime. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "measuring-time",
    "provider": "youtube",
    "videoId": "EmLsnn42_KM",
    "originalTitle": "ВРЕМЯ НЕЛЬЗЯ ИЗМЕРИТЬ. Семихатов и Сурдин",
    "titleRu": "Что мы измеряем, когда измеряем время",
    "channel": "Вселенная Плюс",
    "category": "science",
    "tags": [
      "время",
      "измерения",
      "физика",
      "Алексей Семихатов",
      "Владимир Сурдин"
    ],
    "summaryRu": "Алексей Семихатов и Владимир Сурдин обсуждают физический смысл времени и то, как мы связываем его с измеряемыми процессами.",
    "whyRu": "Предлагает задуматься о привычной величине через устройство измерений. Резкий оригинальный заголовок стоит проверять по аргументам собеседников.",
    "prerequisitesRu": "Полезны основы школьной физики.",
    "audioLanguage": "ru",
    "subtitles": {
      "status": "verified",
      "languages": [
        "ru"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=EmLsnn42_KM",
      "noteRu": "Автоматические субтитры: ru. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 5135,
    "sourceUrl": "https://www.youtube.com/watch?v=EmLsnn42_KM",
    "provenance": {
      "origin": "manual",
      "evidenceUrls": [
        "http://lnfm1.sai.msu.ru/~surdin/general_rep.htm",
        "https://www.youtube.com/watch?v=EmLsnn42_KM"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary source links this exact YouTube ID and identifies the subject. Exact duration and caption tracks come from the observed YouTube upload, not the rounded bibliography runtime. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "dark-matter",
    "provider": "youtube",
    "videoId": "0pD-T6SpGVU",
    "originalTitle": "НЕВИДИМОЕ ВЕЩЕСТВО, ИЗ КОТОРОГО СОСТОИТ ВСЕЛЕННАЯ: ТЁМНАЯ МАТЕРИЯ. Семихатов, Сурдин, Боос",
    "titleRu": "Тёмная материя: что стоит за наблюдениями",
    "channel": "Вселенная Плюс",
    "category": "science",
    "tags": [
      "тёмная материя",
      "космология",
      "физика частиц",
      "Эдуард Боос",
      "Алексей Семихатов",
      "Владимир Сурдин"
    ],
    "summaryRu": "Алексей Семихатов, Владимир Сурдин и Эдуард Боос обсуждают тёмную материю и связь астрономических наблюдений с физикой частиц.",
    "whyRu": "Даёт повод различать свидетельства гравитационных эффектов и пока не установленную природу частиц тёмной материи.",
    "prerequisitesRu": "Желательно помнить школьные представления о гравитации и строении вещества.",
    "audioLanguage": "ru",
    "subtitles": {
      "status": "verified",
      "languages": [
        "ru"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=0pD-T6SpGVU",
      "noteRu": "Автоматические субтитры: ru. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 5568,
    "sourceUrl": "https://www.youtube.com/watch?v=0pD-T6SpGVU",
    "provenance": {
      "origin": "manual",
      "evidenceUrls": [
        "http://lnfm1.sai.msu.ru/~surdin/general_rep.htm",
        "https://www.youtube.com/watch?v=0pD-T6SpGVU"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Primary source links this exact YouTube ID and identifies the subject. Exact duration and caption tracks come from the observed YouTube upload, not the rounded bibliography runtime. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "alphago",
    "provider": "youtube",
    "videoId": "WXuK6gekU1Y",
    "originalTitle": "AlphaGo - The Movie | Full award-winning documentary",
    "channel": "Google DeepMind",
    "category": "films",
    "sourceUrl": "https://www.youtube.com/watch?v=WXuK6gekU1Y",
    "provenance": {
      "origin": "hackertube",
      "evidenceUrls": [
        "https://www.reelasdirt.com/alphago",
        "https://tribecafilm.com/festival/archive/alphago-2017"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Production-site WATCH FREE ON YOUTUBE link points to this exact ID. The other on-page embedded ID differs and must not replace the explicit full-film release link; its contents were not inspected. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "titleRu": "AlphaGo: человек за игровым столом",
    "tags": [
      "документальный фильм",
      "искусственный интеллект",
      "DeepMind",
      "го"
    ],
    "summaryRu": "Документальный фильм Грега Коса о команде AlphaGo и матче с чемпионом Ли Седолем в Сеуле в 2016 году.",
    "whyRu": "Позволяет увидеть человеческую сторону соревнования и обсудить, что именно показывает победа программы над сильным игроком.",
    "prerequisitesRu": "Техническая подготовка не нужна. Это документальный рассказ, а не учебник или проверка всех заявлений участников.",
    "audioLanguage": "en",
    "audioNoteRu": "В фильме звучат английский и корейский. Английский выбран как основной язык для фильтра; это не англоязычный фильм без других языков.",
    "subtitles": {
      "status": "verified",
      "languages": [
        "en",
        "en-GB",
        "fr"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=WXuK6gekU1Y",
      "noteRu": "Дорожки без отметки автогенерации: en-GB, fr. Автоматические субтитры: en. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 5428,
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
  {
    "id": "the-thinking-game",
    "provider": "youtube",
    "videoId": "d95J8yzvjbQ",
    "originalTitle": "The Thinking Game | Full documentary | Tribeca Film Festival official selection",
    "channel": "Google DeepMind",
    "category": "films",
    "sourceUrl": "https://www.youtube.com/watch?v=d95J8yzvjbQ",
    "provenance": {
      "origin": "manual",
      "evidenceUrls": [
        "https://www.reelasdirt.com/the-thinking-game",
        "https://tribecafilm.com/festival/archive/thinking-game-2024",
        "https://blog.google/innovation-and-ai/models-and-research/google-deepmind/the-thinking-game/"
      ],
      "checkedAt": "2026-11-06",
      "notes": "Production-site WATCH FREE ON YOUTUBE link points to this exact ID. The other on-page embedded ID differs and must not replace the explicit full-film release link; its contents were not inspected. Exact-upload metadata, captions and watch-page playback observed on 2026-11-06. Audio-language evidence follows original audio-track metadata and publisher/source corroboration, not the browser-selected dub."
    },
    "titleRu": "The Thinking Game: внутри DeepMind",
    "tags": [
      "документальный фильм",
      "искусственный интеллект",
      "DeepMind",
      "AlphaFold"
    ],
    "summaryRu": "Грег Кос следит за Демисом Хассабисом и командой DeepMind в течение пяти лет, включая работу над AlphaFold.",
    "whyRu": "Показывает исследовательскую работу изнутри; заявления участников об искусственном интеллекте стоит отличать от независимой оценки результатов.",
    "prerequisitesRu": "Техническая подготовка не нужна. Это документальный рассказ, а не учебник или проверка всех заявлений участников.",
    "audioLanguage": "en",
    "audioNoteRu": "Оригинальный звук на английском.",
    "subtitles": {
      "status": "verified",
      "languages": [
        "zh-Hans",
        "zh-Hant",
        "en",
        "en-GB",
        "de",
        "hi",
        "ja",
        "ko",
        "pt-BR",
        "es-419"
      ],
      "evidenceUrl": "https://www.youtube.com/watch?v=d95J8yzvjbQ",
      "noteRu": "Дорожки без отметки автогенерации: zh-Hans, zh-Hant, en-GB, de, hi, ja, ko, pt-BR, es-419. Автоматические субтитры: en. Возможны ошибки распознавания и перевода."
    },
    "durationSeconds": 5047,
    "availability": {
      "status": "playback-verified",
      "checkedAt": "2026-11-06",
      "evidence": "YouTube watch page started with nonpaused media, currentTime > 1 and videoWidth > 0; playability OK and playableInEmbed true. Site embed and deployed-origin playback require separate checks."
    }
  },
];

export const collections: Collection[] = [
  {
    slug: "start-here",
    titleRu: "С чего начать",
    descriptionRu: "Сначала разберитесь с простотой программ, затем смените масштаб на Вселенную и закончите историей AlphaGo. Порядок можно менять под свой интерес.",
    videoIds: ["simple-made-easy", "universe-shape", "alphago"],
  },
  {
    slug: "reliable-systems",
    titleRu: "Когда система не должна падать",
    descriptionRu: "От переплетённых зависимостей к изолированным процессам, затем к полётному компьютеру «Аполлона». Два разных доклада об AGC дают исторический и технический ракурсы.",
    videoIds: ["simple-made-easy", "soul-of-erlang-elixir", "apollo-guidance-light-years", "ultimate-apollo-guidance"],
  },
  {
    slug: "learning-machines",
    titleRu: "Как машины учатся, а люди проверяют",
    descriptionRu: "Начните с фильма AlphaGo, соберите движок градиентов вместе с Карпати и вернитесь к исследовательской команде в The Thinking Game. Оба фильма ведут к официальным полным выпускам.",
    videoIds: ["alphago", "building-micrograd", "the-thinking-game"],
  },
  {
    slug: "understanding-universe",
    titleRu: "Как мы узнаём Вселенную",
    descriptionRu: "Форма Вселенной, поиск жизни на экзопланетах, измерение времени и тёмная материя: четыре разговора о наблюдениях и границах нашего знания.",
    videoIds: ["universe-shape", "exoplanet-life", "measuring-time", "dark-matter"],
  },
];
