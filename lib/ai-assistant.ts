import type { Lang } from "@/lib/i18n";
import { PLATFORM_FEE_PERCENT } from "@/lib/fees";
import { HELP_ARTICLES, type HelpArticle } from "@/lib/help-articles";

export interface AssistantLink {
  label: string;
  href: string;
}

export interface AssistantReply {
  reply: string;
  suggestions: string[];
  links: AssistantLink[];
  suggestSupport: boolean;
  mode: "ai" | "kb";
}

interface KnowledgeTopic {
  id: string;
  patterns: RegExp[];
  keywords: string[];
  priority: number;
  reply: Record<Lang, string>;
  links: Record<Lang, AssistantLink[]>;
  suggestions: Record<Lang, string[]>;
  suggestSupport?: boolean;
}

const DEFAULT_SUGGESTIONS: Record<Lang, string[]> = {
  uz: [
    "Platforma qanday ishlaydi?",
    "Ro'yxatdan qanday o'tiladi?",
    "To'lov va Escrow kafolati bormi?",
    "Mutaxassis bo'lib qanday boshlayman?",
  ],
  ru: [
    "Как работает платформа?",
    "Как зарегистрироваться?",
    "Как работает оплата и эскроу?",
    "Как стать специалистом?",
  ],
  en: [
    "How does Bobololadono work?",
    "How do I register?",
    "How do payments & escrow work?",
    "How do I start as a specialist?",
  ],
};

function normalizeQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[`'’ʻʼ‘´]/g, "")
    .replace(/oʻ|o'|о/g, "o")
    .replace(/[^\p{L}\p{N}\s?!-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Foydalanuvchi yozgan tilni aniqlaydi; aniq bo'lmasa UI tiliga tushadi. */
export function resolveAssistantLang(message: string, fallback: Lang): Lang {
  const clean = message.trim();
  if (!clean) return fallback;

  const hasCyrillic = /[\u0400-\u04FF]/.test(clean);
  if (hasCyrillic) return "ru";

  const lower = clean.toLowerCase();
  const uzMarkers =
    /\b(salom|assalom|qanday|qanaqa|qayerda|necha|qancha|tolov|to'lov|ish|mutaxassis|xaridor|royxat|ro'yxat|pul|yordam|nima|kim|menga|kerak|bormi|haqida|shartnoma|ilova)\b/i;
  if (uzMarkers.test(lower)) return "uz";

  const enMarkers =
    /\b(hello|hi|how|what|where|payment|escrow|register|specialist|client|buyer|withdraw|fee|price|help|dispute|contract)\b/i;
  if (enMarkers.test(lower)) return "en";

  return fallback;
}

const TOPICS: KnowledgeTopic[] = [
  {
    id: "thanks",
    priority: 6,
    patterns: [
      /^(rahmat|raxmat|tushunarli|tushundim|zo'r|zor|yaxshi|spasibo|blagodaryu|ponyatno|thanks|thank you|got it)\b/i,
    ],
    keywords: ["rahmat", "raxmat", "tushunarli", "tushundim", "спасибо", "понятно", "thanks", "thank"],
    reply: {
      uz: "Arzimaydi! Yana biror savolingiz bo'lsa, bemalol yozing yoki mikrofon tugmasini bosib ovozli so'rang. Omad tilayman!",
      ru: "Пожалуйста! Если появятся ещё вопросы — просто напишите или спросите голосом через микрофон. Удачи!",
      en: "You're welcome! Whenever you have another question, feel free to type or use the microphone button. Good luck!",
    },
    links: {
      uz: [
        { label: "Bozor sahifasi", href: "/bozor" },
        { label: "Yordam markazi", href: "/yordam-markazi" },
      ],
      ru: [
        { label: "Биржа", href: "/bozor" },
        { label: "Центр помощи", href: "/yordam-markazi" },
      ],
      en: [
        { label: "Marketplace", href: "/bozor" },
        { label: "Help Center", href: "/yordam-markazi" },
      ],
    },
    suggestions: DEFAULT_SUGGESTIONS,
  },
  {
    id: "greeting",
    priority: 5,
    patterns: [
      /^(salom|assalomu alaykum|assalom|hayrli|xayrli|qalay|privet|zdravstvuyte|hello|hi|hey)\b/i,
    ],
    keywords: ["salom", "assalomu", "alaykum", "привет", "здравствуйте", "hello", "hey"],
    reply: {
      uz: "Assalomu alaykum! Men Bobololadono platformasining AI yordamchisiman.\n\nSizga ro'yxatdan o'tish, loyiha joylashtirish, mutaxassis bo'lish, Payme/bank orqali to'lovlar, Escrow kafolati yoki pul yechish bo'yicha darhol aniq javob bera olaman. Savolingizni yozing yoki quyidagi tezkor tugmalardan birini tanlang.",
      ru: "Здравствуйте! Я AI-помощник платформы Bobololadono.\n\nПомогу разобраться с регистрацией, размещением заказа, работой специалистом, оплатой через Payme/банк, защитой эскроу или выводом средств. Напишите свой вопрос или выберите подсказку ниже.",
      en: "Hello! I'm the Bobololadono AI assistant.\n\nI can help you with registration, posting projects, working as a specialist, Payme/bank payments, escrow protection, or withdrawals. Ask a question or pick one of the quick options below.",
    },
    links: {
      uz: [
        { label: "Bozorni ko'rish", href: "/bozor" },
        { label: "Ro'yxatdan o'tish", href: "/royxatdan-otish" },
        { label: "Yordam markazi", href: "/yordam-markazi" },
      ],
      ru: [
        { label: "Смотреть биржу", href: "/bozor" },
        { label: "Регистрация", href: "/royxatdan-otish" },
        { label: "Центр помощи", href: "/yordam-markazi" },
      ],
      en: [
        { label: "Browse marketplace", href: "/bozor" },
        { label: "Register", href: "/royxatdan-otish" },
        { label: "Help Center", href: "/yordam-markazi" },
      ],
    },
    suggestions: DEFAULT_SUGGESTIONS,
  },
  {
    id: "about_platform",
    priority: 7,
    patterns: [
      /platforma (nima|qanday)|bobololadono (nima|qanday)|nima ish qiladi|как работает платформа|что такое bobololadono|how does (this|the platform|bobololadono) work/i,
    ],
    keywords: ["platforma", "bobololadono", "qanday ishlaydi", "tizim", "платформа", "биржа", "about"],
    reply: {
      uz: `Bobololadono — xaridorlar va tekshirilgan frilanser mutaxassislarni xavfsiz Escrow tizimi orqali bog'lovchi platforma.\n\n• Xaridorlar ish e'loni beradi yoki tayyor xizmatni tanlaydi (xaridor uchun komissiya 0%).\n• Mutaxassislar buyurtmalarga taklif yuboradi yoki o'z xizmatlarini joylaydi (faqat qabul qilingan bosqichdan ${PLATFORM_FEE_PERCENT}% xizmat haqi).\n• Pul ish bitmaguncha xavfsiz Escrow hisobida saqlanadi, bosqich topshirilgach 3 kun ichida tasdiqlanadi.`,
      ru: `Bobololadono — платформа, соединяющая заказчиков и специалистов через безопасную систему эскроу.\n\n• Заказчики публикуют проекты или выбирают готовые услуги (комиссия для заказчика 0%).\n• Специалисты откликаются на заказы или создают свои услуги (комиссия ${PLATFORM_FEE_PERCENT}% только с принятых этапов).\n• Деньги защищены в эскроу до сдачи работы и проверяются в течение 3 дней.`,
      en: `Bobololadono connects clients and specialists with milestone escrow protection.\n\n• Clients post projects or order listed services (0% fee for clients).\n• Specialists send proposals or publish services (${PLATFORM_FEE_PERCENT}% fee only on approved milestones).\n• Funds stay safely in escrow until deliverables are reviewed (3-day review window).`,
    },
    links: {
      uz: [
        { label: "Bozor sahifasi", href: "/bozor" },
        { label: "Savol-javob", href: "/savol-javob" },
      ],
      ru: [
        { label: "Биржа", href: "/bozor" },
        { label: "Вопросы и ответы", href: "/savol-javob" },
      ],
      en: [
        { label: "Marketplace", href: "/bozor" },
        { label: "FAQ", href: "/savol-javob" },
      ],
    },
    suggestions: {
      uz: [
        "Ro'yxatdan qanday o'tiladi?",
        "Escrow va Payme to'lovi qanday?",
        "Mutaxassis bo'lish uchun nima kerak?",
      ],
      ru: [
        "Как зарегистрироваться?",
        "Как работает оплата и эскроу?",
        "Как стать специалистом?",
      ],
      en: [
        "How do I register?",
        "How do payments & escrow work?",
        "How do I become a specialist?",
      ],
    },
  },
  {
    id: "register_login",
    priority: 10,
    patterns: [
      /royxat|ro'yxat|registrat|akkaunt|hisob och|kirish|login|google|sms|kod kel|parol|регистр|войти|аккаунт|смс|парол|sign up|register|login|otp/i,
    ],
    keywords: [
      "royxatdan",
      "registratsiya",
      "kirish",
      "sms",
      "otp",
      "kod",
      "google",
      "parol",
      "tiklash",
      "регистрация",
      "вход",
      "смс",
      "код",
      "register",
      "signup",
    ],
    reply: {
      uz: "Ro'yxatdan o'tish va kirish juda oson:\n\n1. «Ro'yxatdan o'tish» sahifasida telefon raqamingizni (+998 ...) kiriting — sizga SMS orqali tasdiqlash kodi boradi, yoki Google hisobingiz bilan 1 bosishda kiring.\n2. Kirgandan so'ng rol tanlaysiz: «Xaridor» (ish beruvchi) yoki «Mutaxassis» (ijrochi).\n3. Parolingizni unutgan bo'lsangiz, «Parolni unutdim» sahifasidan SMS orqali tiklashingiz mumkin.\n\nAgar SMS kod kelmayotgan bo'lsa, 60 soniya kutib qayta so'rang yoki Google orqali kiring — muammo saqlansa operatorimizga yozing.",
      ru: "Регистрация и вход занимают пару минут:\n\n1. На странице регистрации введите номер телефона (+998 ...) и подтвердите одноразовым SMS-кодом, либо войдите в 1 клик через Google.\n2. После входа выберите роль: «Клиент» или «Специалист».\n3. Если забыли пароль — его можно восстановить через SMS на странице сброса пароля.\n\nЕсли SMS-код не приходит, подождите 60 секунд и запросите снова, используйте вход через Google или напишите нашему оператору.",
      en: "Registering and signing in is quick:\n\n1. On the registration page, enter your phone number (+998 ...) and verify with the SMS code, or sign in with Google in one click.\n2. Next, choose your role: Client or Specialist.\n3. If you forgot your password, reset it via SMS on the password-reset page.\n\nIf an SMS code doesn't arrive, wait 60 seconds to resend, try Google sign-in, or contact support.",
    },
    links: {
      uz: [
        { label: "Ro'yxatdan o'tish", href: "/royxatdan-otish" },
        { label: "Kirish", href: "/kirish" },
        { label: "Parolni unutdim", href: "/parolni-unutdim" },
      ],
      ru: [
        { label: "Регистрация", href: "/royxatdan-otish" },
        { label: "Вход", href: "/kirish" },
        { label: "Забыли пароль?", href: "/parolni-unutdim" },
      ],
      en: [
        { label: "Sign up", href: "/royxatdan-otish" },
        { label: "Sign in", href: "/kirish" },
        { label: "Reset password", href: "/parolni-unutdim" },
      ],
    },
    suggestions: {
      uz: [
        "Mutaxassis profilini qanday faollashtiraman?",
        "Google orqali kirsam bo'ladimi?",
        "Ish e'lonini qanday joylashtiraman?",
      ],
      ru: [
        "Как активировать профиль специалиста?",
        "Как разместить заказ?",
        "Как работает эскроу?",
      ],
      en: [
        "How do I activate a specialist profile?",
        "How do I post a project?",
        "How does escrow work?",
      ],
    },
    suggestSupport: true,
  },
  {
    id: "become_specialist",
    priority: 10,
    patterns: [
      /mutaxassis bol|mutaxassis sifatida|frilanser|tasdiqlash|xizmat qosh|xizmat yarat|profilni toldir|стать специалистом|фрилансер|создать услугу|become a specialist|seller/i,
    ],
    keywords: [
      "mutaxassis",
      "frilanser",
      "tasdiqlash",
      "ariza",
      "xizmat",
      "profil",
      "специалист",
      "услуга",
      "specialist",
      "service",
      "onboarding",
    ],
    reply: {
      uz: "Mutaxassis sifatida boshlash uchun uzoq kutish shart emas:\n\n1. Ro'yxatdan o'tib «Mutaxassis» rolini tanlang.\n2. Qisqa ro'yxatdan o'tish sahifasida ismingiz va faoliyatingiz haqida ma'lumot kiriting — profilingiz darhol avtomatik faollashadi.\n3. Keyin «Bozor»dagi ochiq ish e'lonlariga taklif yuboring yoki o'zingizning tayyor xizmatingizni yarating.",
      ru: "Начать работу специалистом можно сразу без долгой модерации:\n\n1. Зарегистрируйтесь и выберите роль «Специалист».\n2. Заполните короткую анкету профиля (имя и описание навыков) — активация происходит автоматически.\n3. После этого откликайтесь на открытые заказы на бирже или создайте свою услугу.",
      en: "Getting started as a specialist is instant:\n\n1. Register and choose the Specialist role.\n2. Fill in your short profile setup (name and bio) — your specialist profile activates automatically.\n3. Then send proposals to open jobs on the marketplace or publish your own service.",
    },
    links: {
      uz: [
        { label: "Mutaxassis sozlash", href: "/mutaxassis/settings/royxat" },
        { label: "Xizmat yaratish", href: "/mutaxassis/services/yangi" },
        { label: "Ishlar bozori", href: "/bozor" },
      ],
      ru: [
        { label: "Анкета специалиста", href: "/mutaxassis/settings/royxat" },
        { label: "Создать услугу", href: "/mutaxassis/services/yangi" },
        { label: "Биржа заказов", href: "/bozor" },
      ],
      en: [
        { label: "Specialist setup", href: "/mutaxassis/settings/royxat" },
        { label: "Create service", href: "/mutaxassis/services/yangi" },
        { label: "Marketplace", href: "/bozor" },
      ],
    },
    suggestions: {
      uz: [
        "Mutaxassisdan necha foiz komissiya olinadi?",
        "Ishlagan pulimni kartaga qanday yechaman?",
        "Buyurtmaga taklif qanday yuboriladi?",
      ],
      ru: [
        "Какая комиссия для специалистов?",
        "Как вывести заработанные деньги?",
        "Как отправить отклик на заказ?",
      ],
      en: [
        "What fee does a specialist pay?",
        "How do I withdraw earnings?",
        "How do I send a proposal?",
      ],
    },
  },
  {
    id: "post_job",
    priority: 9,
    patterns: [
      /elon ber|e'lon ber|loyiha joyla|ish ber|mutaxassis yolla|xaridor|buyurtma ber|разместить заказ|создать проект|нанять|post a job|hire/i,
    ],
    keywords: [
      "elon",
      "loyiha",
      "yangi",
      "yollash",
      "xaridor",
      "buyurtma",
      "заказ",
      "проект",
      "нанять",
      "post",
      "hire",
    ],
    reply: {
      uz: "Xaridor sifatida ish buyurtma berish bepul va juda oddiy:\n\n1. «Xaridor» kabinetida «Yangi loyiha» tugmasini bosing (kategoriya, tavsif va byudjetni kiriting).\n2. Mutaxassislar e'loningizga narx va muddat bilan taklif yuboradi.\n3. Yoki «Bozor» sahifasidan tayyor xizmat va mutaxassisni o'zingiz tanlab yollashingiz mumkin.\n\nShartnoma tuzilmaguncha hech qanday pul to'lanmaydi.",
      ru: "Размещение заказа для клиента бесплатно:\n\n1. В кабинете клиента нажмите «Новый проект» и заполните категорию, описание и бюджет.\n2. Специалисты отправят вам отклики с ценой и сроками.\n3. Либо выберите готовую услугу/специалиста прямо на бирже.\n\nДо оформления и финансирования контракта оплата не требуется.",
      en: "Posting a project as a client is completely free:\n\n1. Open your Client dashboard and click New Project (enter category, description, and budget).\n2. Specialists will send proposals with pricing and timeline.\n3. Or browse the marketplace to hire directly.\n\nNo payment is required until you fund the contract.",
    },
    links: {
      uz: [
        { label: "Yangi e'lon yaratish", href: "/xaridor/my-jobs/yangi" },
        { label: "Mutaxassislar katalogi", href: "/xaridor/mutaxassislar" },
        { label: "Bozor", href: "/bozor" },
      ],
      ru: [
        { label: "Создать заказ", href: "/xaridor/my-jobs/yangi" },
        { label: "Каталог специалистов", href: "/xaridor/mutaxassislar" },
        { label: "Биржа", href: "/bozor" },
      ],
      en: [
        { label: "Post a project", href: "/xaridor/my-jobs/yangi" },
        { label: "Find specialists", href: "/xaridor/mutaxassislar" },
        { label: "Marketplace", href: "/bozor" },
      ],
    },
    suggestions: {
      uz: [
        "To'lovni Payme yoki bank orqali qilsa bo'ladimi?",
        "Ish yoqmasa pulim qaytadimi?",
        "Xaridor uchun komissiya bormi?",
      ],
      ru: [
        "Можно ли оплатить через Payme или банк?",
        "Что делать, если работа не подошла?",
        "Есть ли комиссия для клиента?",
      ],
      en: [
        "Can I pay via Payme or bank transfer?",
        "How do escrow refunds work?",
        "Is there a buyer fee?",
      ],
    },
  },
  {
    id: "payments_escrow_fee",
    priority: 10,
    patterns: [
      /tolov|to'lov|payme|bank|rekvizit|komissiya|foiz|escrow|eskrou|qancha ol|kafolat|pul otkaz|оплат|эскроу|комисси|процент|реквизит|перевод|payment|fee|commission|refund/i,
    ],
    keywords: [
      "tolov",
      "payme",
      "escrow",
      "komissiya",
      "foiz",
      "bank",
      "karta",
      "uzcard",
      "humo",
      "rekvizit",
      "оплата",
      "комиссия",
      "эскроу",
      "payment",
      "fee",
    ],
    reply: {
      uz: `To'lovlar, komissiya va Escrow kafolati shunday ishlaydi:\n\n• Komissiya: Xaridor uchun 0% (bepul). Mutaxassisdan faqat tasdiqlangan bosqichdan ${PLATFORM_FEE_PERCENT}% xizmat haqi ushlab qolinadi.\n• To'lov usullari: Payme orqali onlayn to'lov yoki bank hisob raqamiga (B2B) o'tkazma + chek yuklash.\n• Escrow himoyasi: Xaridor shartnoma summasini Escrow hisobiga tushiradi. Ish topshirilgach xaridorda 3 kun tekshirish vaqti bo'ladi. Ish tasdiqlangandagina pul mutaxassis balansiga o'tadi.`,
      ru: `Оплата, комиссия и защита эскроу работают так:\n\n• Комиссия: для заказчика 0% (бесплатно). Со специалиста удерживается ${PLATFORM_FEE_PERCENT}% только с принятых этапов.\n• Способы оплаты: онлайн через Payme или банковским переводом по реквизитам с загрузкой чека.\n• Защита эскроу: клиент вносит сумму в эскроу до начала работы. После сдачи этапа у клиента есть 3 дня на проверку — деньги переводятся специалисту только после приёмки.`,
      en: `Here is how payments, fees, and escrow protection work:\n\n• Fees: 0% for clients. Specialists pay ${PLATFORM_FEE_PERCENT}% only on accepted milestones.\n• Methods: Online via Payme or bank transfer with payment proof upload.\n• Escrow safety: Clients fund the contract into escrow once signed. When a milestone is submitted, the client has 3 days to review before funds release to the specialist.`,
    },
    links: {
      uz: [
        { label: "Escrow maqolasi", href: "/yordam-markazi/escrow-qanday-ishlaydi" },
        { label: "Komissiya va usullar", href: "/yordam-markazi/tolov-usullari-va-komissiya" },
      ],
      ru: [
        { label: "Как работает эскроу", href: "/yordam-markazi/escrow-qanday-ishlaydi" },
        { label: "Оплата и комиссия", href: "/yordam-markazi/tolov-usullari-va-komissiya" },
      ],
      en: [
        { label: "How escrow works", href: "/yordam-markazi/escrow-qanday-ishlaydi" },
        { label: "Payment methods & fees", href: "/yordam-markazi/tolov-usullari-va-komissiya" },
      ],
    },
    suggestions: {
      uz: [
        "Mutaxassis pulini kartaga qanday yechadi?",
        "Shartnomani bekor qilsam pul qaytadimi?",
        "Nizo ochish qanday ishlaydi?",
      ],
      ru: [
        "Как специалист выводит деньги на карту?",
        "Вернутся ли деньги при отмене контракта?",
        "Как открыть спор?",
      ],
      en: [
        "How do specialists withdraw funds?",
        "How do contract cancellations work?",
        "How are disputes resolved?",
      ],
    },
  },
  {
    id: "withdraw_payouts",
    priority: 10,
    patterns: [
      /pul yech|yechib ol|kartaga chiqar|balans|daromad|вывод|вывести|снять деньги|на карту|баланс|withdraw|payout|earnings/i,
    ],
    keywords: ["yechish", "pul yechish", "karta", "balans", "daromad", "вывод", "вывести", "withdraw", "payout"],
    reply: {
      uz: "Mutaxassis ishlagan mablag'ini yechib olish tartibi:\n\n1. Xaridor bosqichni qabul qilishi (yoki 3 kunlik avtomatik tasdiq o'tishi) bilan summa «Yechish mumkin» balansiga tushadi.\n2. Mutaxassis kabinetidagi «Daromad va to'lovlar» (/mutaxassis/billing) bo'limiga kiring.\n3. O'zingizning Uzcard, Humo, Visa yoki Mastercard kartangizga yechib olish so'rovini yuboring — arizalar tekshirilib qo'lda o'tkazib beriladi.",
      ru: "Как специалисту вывести заработанные средства:\n\n1. После приёмки этапа заказчиком (или автоматического подтверждения через 3 дня) деньги зачисляются на баланс «Доступно к выводу».\n2. Откройте раздел «Доходы и выплаты» (/mutaxassis/billing) в кабинете специалиста.\n3. Оформите заявку на вывод на вашу карту (Uzcard, Humo, Visa, Mastercard) — выплаты обрабатываются после проверки.",
      en: "How specialists withdraw earnings:\n\n1. Once a milestone is accepted by the client (or auto-approved after 3 days), the funds appear in your Available balance.\n2. Open Earnings & Payouts (/mutaxassis/billing) in your specialist dashboard.\n3. Submit a withdrawal request to your own bank card (Uzcard, Humo, Visa, or Mastercard).",
    },
    links: {
      uz: [
        { label: "Daromad va pul yechish", href: "/mutaxassis/billing" },
        { label: "Kartalarni boshqarish", href: "/yordam-markazi/bank-kartalarini-boshqarish" },
      ],
      ru: [
        { label: "Доходы и вывод", href: "/mutaxassis/billing" },
        { label: "Управление картами", href: "/yordam-markazi/bank-kartalarini-boshqarish" },
      ],
      en: [
        { label: "Earnings & Payouts", href: "/mutaxassis/billing" },
        { label: "Managing cards", href: "/yordam-markazi/bank-kartalarini-boshqarish" },
      ],
    },
    suggestions: {
      uz: [
        "To'lov qachon chiqariladi?",
        "Nizo chiqsa nima bo'ladi?",
        "Operator bilan bog'lanish",
      ],
      ru: [
        "Когда выплачиваются деньги?",
        "Как разрешаются споры?",
        "Связаться с оператором",
      ],
      en: [
        "When is payment released?",
        "How are disputes resolved?",
        "Contact human support",
      ],
    },
  },
  {
    id: "dispute_cancel",
    priority: 9,
    patterns: [
      /nizo|kelishmovchilik|bekor qil|qaytarib ol|shikoyat|aldab|муаммо|спор|отмен|вернуть деньги|dispute|cancel|refund|complaint/i,
    ],
    keywords: ["nizo", "bekor", "qaytarish", "shikoyat", "muammo", "спор", "отмена", "dispute", "cancel"],
    reply: {
      uz: "Kelishmovchilik yoki shartnomani bekor qilish holatida:\n\n• Ishni qabul qilishdan oldin «O'zgartirish so'rash» tugmasini bosib aniq tuzatishlar kiritishni so'rang.\n• Kelishib bo'lmasa, shartnoma workroom'ida «Nizo ochish» mumkin — bosqich puli muzlatiladi va Bobololadono jamoasi dalillar asosida adolatli qaror chiqaradi.\n• Bekor qilinganda hali qabul qilinmagan Escrow mablag'i xaridor balansiga qaytariladi.",
      ru: "При разногласии или отмене контракта:\n\n• Сначала можно нажать «Запросить доработку» с конкретным комментарием.\n• Если договориться не удаётся, в рабочем пространстве контракта можно открыть спор — средства этапа замораживаются до решения команды Bobololadono.\n• При отмене непринятые средства из эскроу возвращаются на баланс клиента.",
      en: "If a disagreement arises or you need to cancel a contract:\n\n• First try requesting a revision with clear comments inside the workroom.\n• If you can't agree, either side can open a dispute — the milestone funds freeze until the Bobololadono team reviews the evidence.\n• Upon cancellation, unapproved escrow funds are returned to the client's balance.",
    },
    links: {
      uz: [
        { label: "Nizolar qanday hal qilinadi", href: "/yordam-markazi/nizolarni-hal-qilish" },
        { label: "Shartnomani bekor qilish", href: "/yordam-markazi/shartnomani-bekor-qilish" },
      ],
      ru: [
        { label: "Разрешение споров", href: "/yordam-markazi/nizolarni-hal-qilish" },
        { label: "Отмена контракта", href: "/yordam-markazi/shartnomani-bekor-qilish" },
      ],
      en: [
        { label: "Dispute resolution", href: "/yordam-markazi/nizolarni-hal-qilish" },
        { label: "Contract cancellation", href: "/yordam-markazi/shartnomani-bekor-qilish" },
      ],
    },
    suggestions: {
      uz: [
        "Jonli operatorga murojaat qilish",
        "Escrow qanday ishlaydi?",
      ],
      ru: [
        "Написать живому оператору",
        "Как работает эскроу?",
      ],
      en: [
        "Message a live operator",
        "How does escrow work?",
      ],
    },
    suggestSupport: true,
  },
  {
    id: "pwa_app",
    priority: 8,
    patterns: [/ilova|pwa|telefon.*ornat|ekranga qosh|android|iphone|app.*install|приложени|установит/i],
    keywords: ["ilova", "pwa", "ornatish", "telefon", "android", "iphone", "приложение", "install"],
    reply: {
      uz: "Bobololadono'ni telefoningizga ilova sifatida o'rnatishingiz mumkin (App Store/Play Market shart emas):\n\n• Android / Chrome: Ekran pastidagi «Ilovani o'rnatish» bannerini bosing yoki brauzer menyusidan «Ilovani o'rnatish / Add to Home Screen»ni tanlang.\n• iPhone / Safari: «Ulashish» (Share) tugmasini bosib «Asosiy ekranga qo'shish» (Add to Home Screen)ni tanlang.",
      ru: "Bobololadono можно установить на телефон как приложение (PWA):\n\n• Android / Chrome: Нажмите баннер «Установить приложение» или выберите «Установить приложение» в меню браузера.\n• iPhone / Safari: Нажмите «Поделиться» -> «На экран Домой».",
      en: "You can install Bobololadono on your phone like a native app (PWA):\n\n• Android / Chrome: Tap the Install App prompt or open the browser menu and select Install App / Add to Home Screen.\n• iPhone / Safari: Tap Share -> Add to Home Screen.",
    },
    links: {
      uz: [{ label: "Bosh sahifa", href: "/" }],
      ru: [{ label: "Главная", href: "/" }],
      en: [{ label: "Home", href: "/" }],
    },
    suggestions: DEFAULT_SUGGESTIONS,
  },
  {
    id: "human_support",
    priority: 9,
    patterns: [
      /operator|menejer|admin|boglan|aloqa|qo'llab|qollab|telegram|yordam kerak|поддержк|оператор|связать|менеджер|админ|support|human|contact/i,
    ],
    keywords: [
      "operator",
      "menejer",
      "admin",
      "aloqa",
      "telegram",
      "yordam",
      "поддержка",
      "оператор",
      "support",
      "contact",
    ],
    reply: {
      uz: "Albatta! Jonli operatorimiz bilan bog'lanish uchun quyidagi «Operatorga yozish» tugmasini bosing — xabaringiz to'g'ridan-to'g'ri Bobololadono qo'llab-quvvatlash guruhiga (Telegram) yetib boradi va tez orada siz bilan bog'lanishadi.",
      ru: "Конечно! Нажмите кнопку «Написать оператору» ниже — ваше обращение сразу попадёт в службу поддержки Bobololadono, и с вами свяжутся в ближайшее время.",
      en: "Sure! Click «Message support» below — your request goes directly to the Bobololadono support team so a human operator can assist you.",
    },
    links: {
      uz: [
        { label: "Yordam markazi", href: "/yordam-markazi" },
        { label: "Savol-javob", href: "/savol-javob" },
      ],
      ru: [
        { label: "Центр помощи", href: "/yordam-markazi" },
        { label: "Вопросы и ответы", href: "/savol-javob" },
      ],
      en: [
        { label: "Help Center", href: "/yordam-markazi" },
        { label: "FAQ", href: "/savol-javob" },
      ],
    },
    suggestions: DEFAULT_SUGGESTIONS,
    suggestSupport: true,
  },
];

function scoreArticle(queryNorm: string, tokens: string[], article: HelpArticle): number {
  let score = 0;
  const haystacks = [
    normalizeQuery(article.title.uz),
    normalizeQuery(article.title.ru),
    normalizeQuery(article.title.en),
    normalizeQuery(article.summary.uz),
    normalizeQuery(article.summary.ru),
    normalizeQuery(article.summary.en),
    ...article.keywords.map(normalizeQuery),
    ...article.content.uz.map(normalizeQuery),
    ...article.content.ru.map(normalizeQuery),
    ...article.content.en.map(normalizeQuery),
  ];
  const joined = haystacks.join(" ");

  if (queryNorm.length >= 4 && joined.includes(queryNorm)) {
    score += 12;
  }

  for (const token of tokens) {
    if (token.length < 3) continue;
    if (article.keywords.some((k) => normalizeQuery(k).includes(token))) score += 5;
    if (haystacks[0].includes(token) || haystacks[1].includes(token) || haystacks[2].includes(token)) {
      score += 4;
    } else if (joined.includes(token)) {
      score += 1.5;
    }
  }
  return score;
}

function getContextSuggestions(lang: Lang, currentPath?: string): string[] {
  if (currentPath?.startsWith("/mutaxassis")) {
    return {
      uz: [
        "Xizmatimni qanday qo'shaman?",
        "Ishlagan pulimni qanday yechaman?",
        "Komissiya necha foiz?",
      ],
      ru: [
        "Как создать услугу?",
        "Как вывести деньги на карту?",
        "Какая комиссия платформы?",
      ],
      en: [
        "How do I publish a service?",
        "How do I withdraw earnings?",
        "What is the platform fee?",
      ],
    }[lang];
  }
  if (currentPath?.startsWith("/xaridor")) {
    return {
      uz: [
        "Yangi loyihani qanday joylashtiraman?",
        "Payme va Escrow qanday ishlaydi?",
        "Shartnomani bekor qilsa bo'ladimi?",
      ],
      ru: [
        "Как разместить новый заказ?",
        "Как работает Payme и эскроу?",
        "Можно ли отменить контракт?",
      ],
      en: [
        "How do I post a project?",
        "How do Payme and escrow work?",
        "Can I cancel a contract?",
      ],
    }[lang];
  }
  return DEFAULT_SUGGESTIONS[lang];
}

export function answerWithKnowledgeBase(
  rawMessage: string,
  lang: Lang,
  currentPath?: string
): AssistantReply {
  const norm = normalizeQuery(rawMessage);
  const tokens = norm.split(" ").filter((t) => t.length >= 2);

  // 1. Score curated high-confidence intents
  let bestTopic: KnowledgeTopic | null = null;
  let bestTopicScore = 0;

  for (const topic of TOPICS) {
    let score = 0;
    for (const pat of topic.patterns) {
      if (pat.test(rawMessage) || pat.test(norm)) {
        score += topic.priority * 2;
      }
    }
    for (const kw of topic.keywords) {
      const kwNorm = normalizeQuery(kw);
      if (norm.includes(kwNorm)) score += 3;
      else if (tokens.some((t) => t.length >= 4 && kwNorm.includes(t))) score += 1.5;
    }
    if (score > bestTopicScore) {
      bestTopicScore = score;
      bestTopic = topic;
    }
  }

  if (bestTopic && bestTopicScore >= 4) {
    return {
      reply: bestTopic.reply[lang],
      suggestions: bestTopic.suggestions[lang],
      links: bestTopic.links[lang],
      suggestSupport: Boolean(bestTopic.suggestSupport),
      mode: "kb",
    };
  }

  // 2. Fallback to Help Center article scoring
  let bestArticle: HelpArticle | null = null;
  let bestArticleScore = 0;
  for (const article of HELP_ARTICLES) {
    const score = scoreArticle(norm, tokens, article);
    if (score > bestArticleScore) {
      bestArticleScore = score;
      bestArticle = article;
    }
  }

  if (bestArticle && bestArticleScore >= 4) {
    const topParagraphs = bestArticle.content[lang].slice(0, 3).join("\n\n");
    return {
      reply: `${bestArticle.title[lang]}\n\n${topParagraphs}`,
      suggestions: getContextSuggestions(lang, currentPath),
      links: [
        {
          label: bestArticle.title[lang],
          href: `/yordam-markazi/${bestArticle.slug}`,
        },
        {
          label:
            lang === "ru" ? "Центр помощи" : lang === "en" ? "Help Center" : "Yordam markazi",
          href: "/yordam-markazi",
        },
      ],
      suggestSupport: false,
      mode: "kb",
    };
  }

  // 3. Honest fallback when question is outside KB / unclear
  const fallbackReply: Record<Lang, string> = {
    uz: "Savolingizni biroz aniqroq yozishingiz mumkinmi? Men Bobololadono platformasi bo'yicha quyidagi mavzularda aniq yordam bera olaman:\n\n• Ro'yxatdan o'tish (SMS / Google) va profil sozlash\n• Loyiha joylashtirish va mutaxassis yollash\n• Payme / bank to'lovlari, 10% komissiya va Escrow himoyasi\n• Ishlangan pulni kartaga yechish va nizolar\n\nAgar shaxsiy buyurtmangiz yoki to'lov cheki bo'yicha yordam kerak bo'lsa, «Operatorga yozish» tugmasini bosing.",
    ru: "Уточните, пожалуйста, ваш вопрос. Я могу подробно подсказать по платформе Bobololadono:\n\n• Регистрация (SMS / Google) и настройка профиля\n• Размещение заказа и найм специалиста\n• Оплата через Payme / банк, комиссия 10% и защита эскроу\n• Вывод средств на карту и разрешение споров\n\nЕсли нужен разбор по конкретному заказу или чеку, нажмите «Написать оператору».",
    en: "Could you clarify your question a bit? I can help with anything on Bobololadono:\n\n• Registration (SMS / Google) and profile setup\n• Posting projects and hiring specialists\n• Payme / bank transfer payments, 10% fee, and escrow protection\n• Withdrawals to your card and dispute resolution\n\nIf you need account-specific help, click «Message support» below.",
  };

  return {
    reply: fallbackReply[lang],
    suggestions: getContextSuggestions(lang, currentPath),
    links: [
      {
        label: lang === "ru" ? "Центр помощи" : lang === "en" ? "Help Center" : "Yordam markazi",
        href: "/yordam-markazi",
      },
      {
        label: lang === "ru" ? "Частые вопросы" : lang === "en" ? "FAQ" : "Savol-javob",
        href: "/savol-javob",
      },
    ],
    suggestSupport: true,
    mode: "kb",
  };
}

/** Tashqi LLM (GEMINI_API_KEY / OPENAI_API_KEY) ulanganida aniq faktlarga asoslangan prompt. */
export function buildAssistantSystemPrompt(lang: Lang, currentPath?: string, kbContext?: string): string {
  const langName = lang === "ru" ? "Russian" : lang === "en" ? "English" : "Uzbek (Latin script)";
  return [
    `You are Bobo AI, the official helpful assistant for the Bobololadono freelance & escrow marketplace (bobololadono.uz).`,
    `Always reply in ${langName}, concisely (2-5 short sentences or clean bullet points), politely, and accurately.`,
    `Verified platform facts (NEVER contradict or invent prices/features not listed here):`,
    `- Clients (Xaridorlar) pay 0% platform fee to post jobs, send offers, or hire.`,
    `- Specialists (Mutaxassislar) pay a ${PLATFORM_FEE_PERCENT}% platform fee only on accepted milestones. No hidden fees or subscriptions.`,
    `- Registration (/royxatdan-otish) works with phone + SMS OTP or Google OAuth (/kirish). Password reset is at /parolni-unutdim.`,
    `- Specialist setup (/mutaxassis/settings/royxat) activates automatically upon saving.`,
    `- Escrow: Clients fund the full contract in one payment via Payme or bank transfer with receipt upload. When a milestone is submitted, the client has 3 days to inspect before auto-approval unlocks the funds.`,
    `- Withdrawals (/mutaxassis/billing): Specialists withdraw available balance to their own Uzcard, Humo, Visa, or Mastercard via manual transfer request.`,
    `- Disputes: Opened inside contract workrooms (/xaridor/contracts or /mutaxassis/contracts); funds freeze until moderators decide.`,
    `- Never invent phone numbers, admin passwords, API secrets, or unverified features. If the user needs account-specific inspection or human help, advise them to click the "Operatorga yozish" / Support button.`,
    currentPath ? `User is currently viewing route: ${currentPath}` : "",
    kbContext ? `Relevant verified Help Center reference:\n${kbContext}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
