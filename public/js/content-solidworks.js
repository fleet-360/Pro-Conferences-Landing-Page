/*
 * "SOLIDWORKS ומהפכת ה-AI בעולם התעשייה" — 29.12.2026, Google Meet. Served at /solidworks
 * (public/solidworks/index.html). Like content-industry.js: the page has its own texts; the server
 * loads this file (on top of content.js) for the emails, the registrant list and the reminders.
 * Its own eventKey, Meet link and reminder dates keep it apart from the 15.12 conference.
 */
(function (C) {
  C.eventKey = "solidworks";
  C.eventName = "SOLIDWORKS ומהפכת ה-AI בעולם התעשייה";
  C.hero.title = "SOLIDWORKS ומהפכת ה-AI בעולם התעשייה";
  C.site.url = "https://industry-ai.pro-algo.com/solidworks";
  C.contact.items[2] = { icon: "web", label: "אתר", value: "pro-algo.com", href: "https://pro-algo.com" };

  var values = { place: "אונליין ב-Google Meet", date: "יום שלישי, 29.12.2026", time: "10:00–13:00" };
  C.details.forEach(function (d) {
    d.value = values[d.key];
  });

  // A separate Meet meeting, created by hand in office@'s Google Calendar with access "Open".
  // Paste its link here, or set MEET_URL_SOLIDWORKS in Vercel (wins). The main conference uses MEET_URL_MEP.
  C.meet = {
    url: "",
    env: "MEET_URL_SOLIDWORKS",
    organizer: "office@pro-algo.com",
    // Israel time (UTC+2 in December)
    start: "2026-12-29T10:00:00+02:00",
    end: "2026-12-29T13:00:00+02:00",
    button: "הצטרפות לכנס ב-Google Meet",
    calendarButton: "הוספה ליומן Google"
  };

  C.rsvp.notify.subjectYes = "נרשם/ה לכנס SOLIDWORKS: {name}";
  C.rsvp.notify.subjectNo = "נרשם/ה לכנס SOLIDWORKS: {name} (לא יגיע/תגיע)";

  C.rsvp.confirmation.subject = "נרשמת לכנס {title} — 29.12, 10:00";
  C.rsvp.confirmation.heading = "איזה כיף, נרשמת בהצלחה!";
  C.rsvp.confirmation.text =
    "שמחים שנרשמת לכנס {title}. הכנס יתקיים {date} בשעות {time}, אונליין ב-Google Meet. הקישור להצטרפות וכפתור להוספה ליומן נמצאים כאן למטה.";
  C.rsvp.confirmation.placeLabel = "איפה";
  C.rsvp.confirmation.footer = "לשאלות אפשר ליצור איתנו קשר:";

  // Sent at 08:00 Israel time on each date (vercel.json cron runs on these days too)
  C.reminders = [
    {
      date: "2026-12-27",
      subject: "תזכורת: הכנס {title} ביום שלישי, 29.12",
      heading: "נתראה ביום שלישי!",
      text: "רצינו להזכיר שהכנס {title} יתקיים {date} בשעות {time}, אונליין ב-Google Meet. הקישור להצטרפות נמצא כאן למטה."
    },
    {
      date: "2026-12-28",
      subject: "מחר: הכנס {title} — 10:00",
      heading: "נתראה מחר!",
      text: "מחר בשעה 10:00 מתחיל הכנס {title}, אונליין ב-Google Meet. שמרו את הקישור להצטרפות שכאן למטה."
    },
    {
      date: "2026-12-29",
      subject: "היום ב-10:00: הקישור לכנס {title}",
      heading: "הכנס מתחיל היום ב-10:00",
      text: "בעוד שעתיים מתחיל הכנס {title}. לחצו על הכפתור כדי להצטרף ל-Google Meet. מומלץ להיכנס כמה דקות לפני."
    }
  ].map(function (r) {
    return Object.assign({}, C.rsvp.confirmation, r);
  });
})(window.SITE_CONTENT);
