// Lightweight Urdu translation for the main FixIt interface.
// Layout stays left-to-right; only visible text is translated.
const URDU = {
  Dashboard: 'ڈیش بورڈ',
  'Submit Complaint': 'شکایت درج کریں',
  'My Complaints': 'میری شکایات',
  Notifications: 'اطلاعات',
  Feedback: 'رائے',
  'My Profile': 'میرا پروفائل',
  Settings: 'ترتیبات',
  Logout: 'لاگ آؤٹ',
  'Log Out': 'لاگ آؤٹ',
  Home: 'ہوم',
  About: 'تعارف',
  Contact: 'رابطہ',
  Login: 'لاگ ان',
  Register: 'رجسٹر کریں',
  'Get Started': 'شروع کریں',
  'Total Complaints': 'کل شکایات',
  Pending: 'زیر التوا',
  'In Progress': 'جاری ہے',
  Resolved: 'حل شدہ',
  Rejected: 'مسترد',
  Approved: 'منظور شدہ',
  Assigned: 'تفویض شدہ',
  'Submit New Complaint': 'نئی شکایت درج کریں',
  'Report an Issue': 'مسئلہ رپورٹ کریں',
  'Track Active Ticket': 'فعال ٹکٹ دیکھیں',
  'Facility Emergency Desk': 'ایمرجنسی ڈیسک',
  'Quick Log': 'فوری اندراج',
  'Save Preferences': 'ترتیبات محفوظ کریں',
  'Save New Password': 'نیا پاس ورڈ محفوظ کریں',
  'Account Preferences & Localization': 'اکاؤنٹ ترتیبات اور زبان',
  'Interface Language': 'انٹرفیس کی زبان',
  'Time Zone': 'ٹائم زون',
  'Date Display Format': 'تاریخ کا فارمیٹ',
  'Default Campus Building': 'پہلے سے منتخب عمارت',
  'Change Account Password': 'اکاؤنٹ پاس ورڈ تبدیل کریں',
  'Current Password': 'موجودہ پاس ورڈ',
  'New Password': 'نیا پاس ورڈ',
  'Confirm New Password': 'نئے پاس ورڈ کی تصدیق',
  'Enter your current password': 'اپنا موجودہ پاس ورڈ لکھیں',
  Cancel: 'منسوخ کریں',
  'Reset to Defaults': 'اصل ترتیبات بحال کریں',
  Search: 'تلاش کریں',
  'Complaint Details': 'شکایت کی تفصیل',
  'Complaint Submitted': 'شکایت درج ہو گئی',
  Student: 'طالب علم',
  Technician: 'ٹیکنیشن',
  Manager: 'مینیجر',
  Administrator: 'ایڈمنسٹریٹر',
  'Welcome back': 'خوش آمدید',
}

let observer = null
let active = false

const ENGLISH = Object.fromEntries(
  Object.entries(URDU).map(([en, ur]) => [ur, en]),
)

function translateNode(node, dictionary = URDU) {
  if (node.nodeType === Node.TEXT_NODE) {
    const trimmed = node.nodeValue.trim()
    if (dictionary[trimmed]) {
      node.nodeValue = node.nodeValue.replace(trimmed, dictionary[trimmed])
    }
    return
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return
  if (['SCRIPT', 'STYLE', 'TEXTAREA'].includes(node.tagName)) return
  if (node.placeholder && dictionary[node.placeholder]) {
    node.placeholder = dictionary[node.placeholder]
  }
  node.childNodes.forEach((child) => translateNode(child, dictionary))
}

export function setUrduTranslation(enabled) {
  if (typeof document === 'undefined') return
  if (enabled && !active) {
    active = true
    translateNode(document.body)
    observer = new MutationObserver(() => {
      if (active) translateNode(document.body)
    })
    observer.observe(document.body, { childList: true, subtree: true })
  } else if (!enabled && active) {
    active = false
    observer?.disconnect()
    observer = null
    // Translate back in place so unsaved Settings choices are not lost.
    translateNode(document.body, ENGLISH)
  }
}
