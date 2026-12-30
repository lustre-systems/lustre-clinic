export type FaqTopic = 'day' | 'patients' | 'money' | 'reminders';

export type FaqAudience = 'doctor' | 'secretary' | 'everyone';

export type FaqFilter = 'all' | 'doctor' | 'secretary';

export type FaqEntry = {
    id: string;
    topic: FaqTopic;
    audience: FaqAudience;
    question: string;
    answer: string;
    keywords: readonly string[];
};

export const FAQ_TOPICS: readonly { topic: FaqTopic; title: string }[] = [
    { topic: 'day', title: 'DAY & APPOINTMENTS' },
    { topic: 'patients', title: 'PATIENTS & RECORDS' },
    { topic: 'money', title: 'MONEY' },
    { topic: 'reminders', title: 'REMINDERS' },
];

export const FAQ: readonly FaqEntry[] = [
    {
        id: 'book',
        topic: 'day',
        audience: 'secretary',
        question: 'How do I book an appointment?',
        answer: 'On the Day tab, tap the + button and choose Another time. Pick the patient, what the visit is for, the day, the time and how long it takes, then tap Book it. You can also book from a patient’s record with Book appointment. Two bookings can never overlap: a slot that is taken cannot be booked.',
        keywords: ['booking', 'schedule', 'new appointment', 'حجز', 'موعد'],
    },
    {
        id: 'walk-in',
        topic: 'day',
        audience: 'secretary',
        question: 'A patient walked in without a booking. What do I do?',
        answer: 'On the Day tab, tap the + button and choose Now — walk-in. A walk-in is booked and checked in at once, starting now, so it always lands on today. If the clinic or the branch is closed today, there is no walk-in to take.',
        keywords: ['walkin', 'no appointment', 'drop in', 'حضور مباشر', 'بدون موعد'],
    },
    {
        id: 'check-in',
        topic: 'day',
        audience: 'secretary',
        question: 'How do I check a patient in when they arrive?',
        answer: 'Tap their appointment on the Day tab, then tap Check in.',
        keywords: ['arrived', 'arrival', 'waiting room', 'وصل', 'تسجيل الحضور'],
    },
    {
        id: 'move-cancel',
        topic: 'day',
        audience: 'secretary',
        question: 'How do I move or cancel an appointment?',
        answer: 'Tap the appointment, then tap Reschedule to pick a new day and time, or Cancel to free the slot. Cancelling deletes nothing: the patient keeps their record and their history.',
        keywords: ['reschedule', 'change time', 'delete booking', 'تغيير الموعد', 'إلغاء'],
    },
    {
        id: 'no-show',
        topic: 'day',
        audience: 'everyone',
        question: 'A patient never came. Does the app mark them as missed?',
        answer: 'No. Nothing changes on a timer. Tap the appointment and choose No-show. The slot goes back on the day and the visit is left unbooked, so you can book them again when they call.',
        keywords: ['missed', 'did not come', 'absent', 'لم يحضر', 'غياب'],
    },
    {
        id: 'finish',
        topic: 'day',
        audience: 'doctor',
        question: 'How do I finish a visit and send the patient to the desk?',
        answer: 'Tap Finish visit. The app asks whether the procedures need editing first. Tap Edit procedures to fix them now, or Finish without editing and the desk enters them later from your notes. Either way, the patient goes to the desk to pay.',
        keywords: ['done', 'end visit', 'checkout', 'إنهاء الزيارة', 'الاستقبال'],
    },
    {
        id: 'last-done',
        topic: 'day',
        audience: 'everyone',
        question: 'I tapped something by mistake. How do I see what I just did?',
        answer: 'Open Last done on the Day tab. It lists what you did on this phone recently, like bookings, check-ins and payments, and you can open any of them to put it right.',
        keywords: ['undo', 'mistake', 'history', 'wrong', 'آخر ما فعلت', 'خطأ'],
    },
    {
        id: 'lab',
        topic: 'day',
        audience: 'everyone',
        question: 'What does Lab pending mean?',
        answer: 'The visit needs a crown, bridge or denture back from the lab first. When the work arrives, tap Lab’s back. Until then, its reminder warns that the lab is not back yet, so you don’t call the patient in too early.',
        keywords: ['crown', 'bridge', 'denture', 'معمل', 'تاج'],
    },
    {
        id: 'requirements',
        topic: 'patients',
        audience: 'everyone',
        question: 'How do I keep track of a test or a form a patient needs first?',
        answer: 'Open the patient’s record and tap Requirements. Each one is Pending until the patient is told, Requested once they are, and Done when it is back, with who did it and when. Booking a procedure adds what it needs by itself. Reminders › Requirements lists everyone still to tell, and the visit and check-in say what is not done. You can always check the patient in anyway.',
        keywords: [
            'blood test',
            'x-ray',
            'consent',
            'clearance',
            'pending',
            'requested',
            'متطلبات',
            'تحليل',
            'أشعة',
        ],
    },
    {
        id: 'requirements-setup',
        topic: 'patients',
        audience: 'doctor',
        question: 'How do I set what a procedure needs before it?',
        answer: 'In settings, open Procedures & prices, tap the procedure and add to Needed before it. Every patient it is planned or booked for from then on gets those as Pending. Requirements in settings turns a name off and changes the WhatsApp message.',
        keywords: ['default', 'implant', 'template', 'message', 'متطلبات', 'قالب', 'زراعة'],
    },
    {
        id: 'self-fill',
        topic: 'patients',
        audience: 'secretary',
        question: 'Can a patient fill in their own details?',
        answer: 'Yes. On New patient, tap Let the patient fill this in and hand them the phone. It opens in Arabic, with English at the top. They answer one question at a time and can skip any. When they give it back, press and hold the button at the bottom, check what they typed, and tap Save patient. Nothing is saved before that. If their phone is already on file, the app offers to update that record instead.',
        keywords: ['self fill', 'hand the phone', 'patient form', 'tablet', 'يملأ بنفسه', 'استمارة'],
    },
    {
        id: 'find-patient',
        topic: 'patients',
        audience: 'everyone',
        question: 'How do I find a patient?',
        answer: 'Open the Patients tab and type part of their name or phone number. Open the patient to see their details, answers and full visit history.',
        keywords: ['search', 'lookup', 'phone number', 'بحث', 'مريض'],
    },
    {
        id: 'old-visit',
        topic: 'patients',
        audience: 'secretary',
        question: 'How do I add a visit from the paper book?',
        answer: 'Open the patient’s record and tap Old visit. Pick the day it happened, what was done and what was paid on the day. It joins their history like any other visit.',
        keywords: ['paper', 'past visit', 'history', 'زيارة سابقة', 'الدفتر'],
    },
    {
        id: 'patient-fields',
        topic: 'patients',
        audience: 'doctor',
        question: 'Can we change the questions asked for each patient?',
        answer: 'Yes, from Patient fields in settings on the admin phone. You can add a question, make it required, reorder it or deactivate it. Answers already given stay on each record.',
        keywords: ['custom questions', 'form', 'medical history', 'أسئلة', 'حقول المريض'],
    },
    {
        id: 'backups',
        topic: 'patients',
        audience: 'doctor',
        question: 'Is the clinic’s data backed up?',
        answer: 'Yes. Backups in settings on the admin phone shows when the last one ran. If backups stop, a warning shows at the top of settings. Open Backups and sign in to Google Drive again.',
        keywords: ['backup', 'google drive', 'lost', 'نسخ احتياطي'],
    },
    {
        id: 'partial-payment',
        topic: 'money',
        audience: 'secretary',
        question: 'The patient can’t pay everything today. Is that a problem?',
        answer: 'No. Paying part is normal. Record what they paid and the rest stays on their balance, carried to their next visit. Their record shows what they still owe.',
        keywords: ['balance', 'owe', 'debt', 'remaining', 'باقي', 'رصيد'],
    },
    {
        id: 'record-payment',
        topic: 'money',
        audience: 'secretary',
        question: 'How do I record a payment outside a visit?',
        answer: 'Open the patient’s record and tap Record payment. Pick how they paid. If you choose Other, add a note saying what it was.',
        keywords: ['pay', 'cash', 'visa', 'instapay', 'دفعة', 'دفع'],
    },
    {
        id: 'price-change',
        topic: 'money',
        audience: 'doctor',
        question: 'If we change a price, do old visits change too?',
        answer: 'No. Each visit keeps the price from the day it happened. Prices are changed from Procedures & prices in settings on the admin phone.',
        keywords: ['price list', 'cost', 'سعر', 'أسعار'],
    },
    {
        id: 'who-owes',
        topic: 'money',
        audience: 'everyone',
        question: 'Where do I see who owes the clinic money, and the takings?',
        answer: 'On the Patients tab, choose Who owes to see every open balance, largest first. Takings for any period are on the Stats tab of the admin phone.',
        keywords: ['takings', 'income', 'revenue', 'stats', 'المدينون', 'الإيراد'],
    },
    {
        id: 'expenses',
        topic: 'money',
        audience: 'doctor',
        question: 'How do I add the lab bill, rent or another monthly cost?',
        answer: 'On the Stats tab, tap Add expense on the Cost card. Pick the category, the month and the amount, and a branch if the cost belongs to one. Expenses come off the profit in This month, This year and All time. Today and This week leave them out, because a monthly bill can’t be split into days. A cost with no branch stays on its own Clinic-wide line and is not split between branches.',
        keywords: ['expense', 'lab bill', 'rent', 'salary', 'profit', 'مصروف', 'مصروفات', 'إيجار', 'مرتبات'],
    },
    {
        id: 'branch-profit',
        topic: 'money',
        audience: 'doctor',
        question: 'How do I see which branch makes more?',
        answer: 'The Branches card on the Stats tab has a bar for each branch, side by side, for every day, week, month or year in the period. Clinic-wide costs hang below the line. Under the chart, each branch is listed with its profit, how many days it worked and its profit per working day, then the clinic-wide costs and the total. Tap a bar to see that one, and tap it again to go back. When branches work a different number of days, compare the profit per working day.',
        keywords: ['branches', 'compare', 'per day', 'working days', 'فرع', 'الفروع', 'مقارنة'],
    },
    {
        id: 'reminders-alarm',
        topic: 'reminders',
        audience: 'secretary',
        question: 'The reminder alarm keeps going off. How do I stop it?',
        answer: 'It repeats until the list is clear, so send or skip each reminder. To quiet it for the rest of the day, turn off the switch at the top of Reminders › Visits. It never rings overnight.',
        keywords: ['notification', 'ringing', 'snooze', 'منبه', 'إشعار'],
    },
    {
        id: 'reminders-settings',
        topic: 'reminders',
        audience: 'secretary',
        question: 'How do I change when reminders come, or what they say?',
        answer: 'Open Reminders in settings. Set how many days before the visit a reminder is due, the time the notification comes, and the message itself.',
        keywords: ['time', 'wording', 'template', 'message text', 'قالب', 'وقت'],
    },
];

export function visibleTo(filter: FaqFilter, entry: { audience: FaqAudience }): boolean {
    return filter === 'all' || entry.audience === 'everyone' || entry.audience === filter;
}

export function phoneFilter(role: FaqAudience, wide: boolean): FaqFilter {
    return wide || role === 'everyone' ? 'all' : role;
}

export function normalize(text: string): string {
    return text
        .toLowerCase()
        .replace(/[ً-ٰٟـ]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function searchFaq(
    entries: readonly FaqEntry[],
    query: string,
    translate: (copy: string) => string,
): FaqEntry[] {
    const words = normalize(query).split(' ').filter(Boolean);
    if (words.length === 0) return [];

    const hits: { entry: FaqEntry; score: number }[] = [];
    for (const entry of entries) {
        const question = normalize(`${entry.question} ${translate(entry.question)}`);
        const rest = normalize([entry.answer, translate(entry.answer), ...entry.keywords].join(' '));
        if (!words.every((word) => question.includes(word) || rest.includes(word))) continue;
        hits.push({ entry, score: words.filter((word) => question.includes(word)).length });
    }
    return hits.sort((a, b) => b.score - a.score).map((hit) => hit.entry);
}
