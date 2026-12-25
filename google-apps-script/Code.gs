// ============================================
// SPOTIFY PAYMENTS - GITHUB CDN VERSION
// ============================================
//
// Ένα "εξάμηνο" (period) ταυτοποιείται ΠΑΝΤΑ ως {year, month} με month 2 = Μαρ
// και 8 = Σεπ. Ποτέ μη συγκρίνεις περιόδους ως Date ή ως string: τα κελιά του
// sheet είναι μεσάνυχτα σε ώρα Ελλάδας, ενώ το new Date('2023-09-01') είναι
// μεσάνυχτα UTC — η διαφορά των 3 ωρών έριχνε τις τιμές ένα εξάμηνο πίσω.

// Τα εξάμηνα ορίζονται σε ώρα Ελλάδας. ΔΕΝ χρησιμοποιούμε
// Session.getScriptTimeZone() γι' αυτό: αν κάποτε αλλάξει το timezone του
// project, οι ήδη αποθηκευμένες ημερομηνίες θα διαβάζονταν έναν μήνα πίσω.
const BUSINESS_TZ = 'Europe/Athens';

// Το ID του spreadsheet ζει σε Script Property, όχι εδώ: αυτό το αρχείο είναι
// σε δημόσιο repo και το ID είναι αρκετό για να διαβάσει κάποιος το sheet -
// μαζί με τη γραμμή των email - αν το sharing επιτρέπει "anyone with the link".
const SHEET_NAME = 'Sheet1';
const COST_UNTIL_SEP_2023 = 12;
const COST_UNTIL_SEP_2025 = 13;
const COST_FROM_SEP_2025 = 15;

// GitHub Configuration - Data Repo (Public)
// Το token ζει σε Script Property: Project Settings → Script Properties →
// GITHUB_TOKEN. ΠΟΤΕ hardcoded — ο κώδικας μοιράζεται, το token όχι.
const GITHUB_REPO = 'angelospk/spot_cache'; // Public repo
const GITHUB_FILE_PATH = 'data.json';
const GITHUB_BRANCH = 'main';

// Properties για tracking
const PROP_LAST_MODIFIED = 'last_sheet_modified';
const PROP_LAST_EMAIL_PERIOD = 'last_email_period'; // periodKey, όχι ημερομηνία
const PROP_REMINDER_SENT_PREFIX = 'reminder_sent:'; // periodKey:name -> "1"
const PROP_GITHUB_TOKEN = 'GITHUB_TOKEN';
const PROP_SPREADSHEET_ID = 'SPREADSHEET_ID';

const GREEK_MONTHS = [
  'Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μαϊ', 'Ιουν',
  'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοε', 'Δεκ'
];

function getSpreadsheetId() {
  const id = PropertiesService.getScriptProperties().getProperty(PROP_SPREADSHEET_ID);
  if (!id) {
    throw new Error(
      'Λείπει το SPREADSHEET_ID. Project Settings → Script Properties → πρόσθεσέ το.'
    );
  }
  return id;
}

function getGitHubToken() {
  const token = PropertiesService.getScriptProperties().getProperty(PROP_GITHUB_TOKEN);
  if (!token) {
    throw new Error(
      'Λείπει το GITHUB_TOKEN. Project Settings → Script Properties → πρόσθεσέ το.'
    );
  }
  return token;
}

// ============================================
// PERIODS (η μοναδική πηγή αλήθειας για εξάμηνα)
// ============================================

// Διαβάζει ένα κελί ημερομηνίας του sheet ως {year, month}. Δέχεται είτε Date
// (ό,τι γράφει το Sheets) είτε string, και το ερμηνεύει πάντα σε ώρα Ελλάδας.
function periodFromCell(cell) {
  const date = (cell instanceof Date) ? cell : new Date(cell);
  if (isNaN(date.getTime())) {
    throw new Error(`Μη έγκυρη ημερομηνία περιόδου: ${cell}`);
  }

  const period = {
    year: parseInt(Utilities.formatDate(date, BUSINESS_TZ, 'yyyy'), 10),
    month: parseInt(Utilities.formatDate(date, BUSINESS_TZ, 'M'), 10) - 1
  };

  // Μόνο Μάρτιος και Σεπτέμβριος είναι έγκυρες αρχές εξαμήνου. Αν δεις αυτό το
  // log, κάποια γραμμή του sheet έχει χαλασμένη ημερομηνία και τιμολογείται
  // σιωπηλά με λάθος τιμή.
  if (period.month !== 2 && period.month !== 8) {
    Logger.log(`⚠️ Ύποπτη ημερομηνία εξαμήνου: ${formatPeriod(period)}`);
  }

  return period;
}

// Συγκρίσιμος ακέραιος: μεγαλύτερος = πιο πρόσφατο εξάμηνο.
function periodKey(period) {
  return period.year * 12 + period.month;
}

// Μεσάνυχτα Ελλάδας της 1ης του μήνα — ίδιο "σχήμα" με τις υπάρχουσες γραμμές.
function periodToDate(period) {
  const month = `0${period.month + 1}`.slice(-2);
  return Utilities.parseDate(`${period.year}-${month}-01`, BUSINESS_TZ, 'yyyy-MM-dd');
}

function formatPeriod(period) {
  return `${GREEK_MONTHS[period.month]} ${period.year}`;
}

function getCostForPeriod(cell) {
  const key = periodKey(periodFromCell(cell));

  if (key < periodKey({ year: 2023, month: 8 })) return COST_UNTIL_SEP_2023;
  if (key < periodKey({ year: 2025, month: 8 })) return COST_UNTIL_SEP_2025;
  return COST_FROM_SEP_2025;
}

function getCurrentPeriod() {
  const now = new Date();
  const year = parseInt(Utilities.formatDate(now, BUSINESS_TZ, 'yyyy'), 10);
  const month = parseInt(Utilities.formatDate(now, BUSINESS_TZ, 'M'), 10); // 1-12

  if (month >= 9) return { year: year, month: 8 };
  if (month >= 3) return { year: year, month: 2 };
  return { year: year - 1, month: 8 };
}

function getNextPeriod(period) {
  return period.month === 8
    ? { year: period.year + 1, month: 2 }
    : { year: period.year, month: 8 };
}

// ============================================
// READ SHEET DATA
// ============================================
function readSheetData() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    throw new Error(`Το sheet "${SHEET_NAME}" δεν βρέθηκε`);
  }

  const data = sheet.getDataRange().getValues();

  if (data.length < 3) {
    throw new Error('Το sheet πρέπει να έχει τουλάχιστον 3 σειρές');
  }

  const emails = data[0].slice(1);
  const names = data[1].slice(1);
  const periods = [];

  for (let i = 2; i < data.length; i++) {
    const dateStr = data[i][0];
    if (!dateStr) continue;

    const payments = data[i].slice(1);
    periods.push({
      date: dateStr,
      payments: payments
    });
  }

  return { names, emails, periods };
}

// ============================================
// BUILD JSON RESPONSE (με UTF-8 encoding)
// ============================================
function buildJsonResponse() {
  const data = readSheetData();

  return {
    periods: data.periods.map(p => p.date),
    members: data.names.map((name, idx) => ({
      name: name, // Θα κρατήσει τους ελληνικούς χαρακτήρες
      data: data.periods.map(p => p.payments[idx] || 0)
    })),
    lastUpdated: new Date().toISOString()
  };
}

// ============================================
// SHEET MODIFICATION TRACKING
// ============================================
function getSheetLastModified() {
  try {
    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const file = DriveApp.getFileById(ss.getId());
    return file.getLastUpdated().getTime();
  } catch (error) {
    Logger.log(`Σφάλμα κατά την ανάκτηση last modified: ${error}`);
    return null;
  }
}

function hasSheetBeenModified() {
  const props = PropertiesService.getScriptProperties();
  const lastTracked = props.getProperty(PROP_LAST_MODIFIED);
  const currentModified = getSheetLastModified();

  if (!lastTracked || !currentModified) {
    return true; // Αν δεν μπορούμε να προσδιορίσουμε, κάνουμε update
  }

  return parseInt(currentModified) > parseInt(lastTracked);
}

function updateLastModifiedTracking() {
  const props = PropertiesService.getScriptProperties();
  const currentModified = getSheetLastModified();
  if (currentModified) {
    props.setProperty(PROP_LAST_MODIFIED, currentModified.toString());
  }
}

// ============================================
// GITHUB API - UPDATE FILE (με UTF-8 support)
// ============================================
// Σφάλματα που δεν περνάνε μόνα τους: λάθος/ληγμένο token, λάθος repo. Δεν τα
// καταπίνουμε, γιατί το update τρέχει σε trigger και τα logs δεν τα διαβάζει
// κανείς - το sheet θα άλλαζε και το site θα έδειχνε παλιά δεδομένα σιωπηλά.
function isFatalGitHubCode(responseCode) {
  return responseCode === 401 || responseCode === 403 || responseCode === 404;
}

function updateGitHubFile() {
  Logger.log('=== ΕΝΗΜΕΡΩΣΗ GITHUB FILE ===');

  // Έξω από το try: αν λείπει το token, θέλουμε να σκάσει το execution ώστε να
  // έρθει ειδοποίηση αποτυχίας, όχι ένα log που θα δει κανείς σε τρεις μήνες.
  const token = getGitHubToken();

  try {
    const jsonData = buildJsonResponse();

    // ΣΗΜΑΝΤΙΚΟ: Χρησιμοποιούμε Utilities.newBlob για σωστό UTF-8 encoding
    const jsonString = JSON.stringify(jsonData, null, 2);
    const blob = Utilities.newBlob(jsonString, 'application/json', 'data.json');
    const base64Content = Utilities.base64Encode(blob.getBytes());

    const currentSha = getGitHubFileSha(GITHUB_REPO, GITHUB_FILE_PATH, GITHUB_BRANCH, token);

    const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/${GITHUB_FILE_PATH}`;

    const payload = {
      message: `Update data - ${new Date().toISOString()}`,
      content: base64Content,
      branch: GITHUB_BRANCH
    };

    if (currentSha) {
      payload.sha = currentSha;
    }

    const options = {
      method: 'put',
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json; charset=utf-8'
      },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    };

    const response = UrlFetchApp.fetch(url, options);
    const responseCode = response.getResponseCode();

    if (responseCode === 200 || responseCode === 201) {
      Logger.log('✅ GitHub file ενημερώθηκε επιτυχώς με UTF-8 encoding!');

      // Ενημερώνουμε το tracking
      updateLastModifiedTracking();
      return true;
    }

    Logger.log(`❌ Σφάλμα: ${responseCode}`);
    Logger.log(response.getContentText());

    if (isFatalGitHubCode(responseCode)) {
      throw new Error(
        `GitHub ${responseCode} για ${GITHUB_REPO}. Έληξε ή ανακλήθηκε το ` +
        `GITHUB_TOKEN, ή δεν έχει δικαίωμα εγγραφής στο repo.`
      );
    }

    return false; // προσωρινό (5xx, rate limit): ξαναδοκιμάζει το επόμενο trigger
  } catch (error) {
    Logger.log(`❌ Exception: ${error}`);
    throw error;
  }
}

function getGitHubFileSha(repo, filePath, branch, token) {
  try {
    const url = `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${branch}`;

    const options = {
      method: 'get',
      headers: {
        'Authorization': `token ${token || getGitHubToken()}`,
        'Accept': 'application/vnd.github.v3+json'
      },
      muteHttpExceptions: true
    };

    const response = UrlFetchApp.fetch(url, options);
    const responseCode = response.getResponseCode();

    if (responseCode === 200) {
      const data = JSON.parse(response.getContentText());
      return data.sha;
    }

    return null;
  } catch (error) {
    return null;
  }
}

// ============================================
// PERIODIC CHECK FOR SHEET CHANGES
// ============================================
function checkSheetAndUpdateGitHub() {
  Logger.log('=== ΕΛΕΓΧΟΣ ΓΙΑ ΑΛΛΑΓΕΣ ΣΤΟ SHEET ===');

  if (hasSheetBeenModified()) {
    Logger.log('✅ Το sheet έχει τροποποιηθεί - Ενημέρωση GitHub...');
    updateGitHubFile();
  } else {
    Logger.log('ℹ️ Δεν υπάρχουν αλλαγές στο sheet');
  }
}

// ============================================
// ON EDIT TRIGGER (Αυτόματη ενημέρωση)
// ============================================
function onSheetEdit(e) {
  // Αυτή η συνάρτηση καλείται αυτόματα όταν γίνεται edit
  Logger.log('=== SHEET EDITED - Ενημέρωση GitHub ===');

  // Μικρή καθυστέρηση για να ολοκληρωθεί το save
  Utilities.sleep(2000);

  updateGitHubFile();
}

// ============================================
// API ENDPOINTS
// ============================================

// Κρύβει το email πριν φύγει από τον server: "angelos@gmail.com" -> "a****@gmail.com".
// Αρκεί για να αναγνωρίσει κάποιος το δικό του, δεν αρκεί για να μάθει ξένο.
function maskEmail(email) {
  const value = String(email).trim();
  const at = value.indexOf('@');

  if (at < 1) return '***';
  return `${value[0]}****${value.slice(at)}`;
}

// Το Apps Script δεν μπορεί να στείλει CORS headers, οπότε το site δεν βλέπει
// ποτέ την απάντηση ενός fetch(). Το JSONP είναι ο μόνος τρόπος να επιβεβαιώσει
// ότι όντως αποθηκεύτηκε το email. Δέχεται ΜΟΝΟ όνομα ως παράμετρο — το email
// δεν μπαίνει ποτέ σε query string (καταλήγει σε logs και ιστορικό browser).
function jsonpOrJson(e, payload) {
  const callback = e && e.parameter ? e.parameter.callback : null;
  const body = JSON.stringify(payload);

  // Whitelist στο όνομα του callback: ό,τι μπαίνει εδώ εκτελείται στον browser.
  if (callback && /^[A-Za-z0-9_$]{1,64}$/.test(callback)) {
    return ContentService.createTextOutput(`${callback}(${body});`)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService.createTextOutput(body)
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    // ?action=emailStatus&name=X -> λέει αν έχει καταχωρηθεί email για το άτομο
    if (e && e.parameter && e.parameter.action === 'emailStatus') {
      const name = e.parameter.name;
      const data = readSheetData();
      const idx = data.names.indexOf(name);

      if (idx === -1) {
        return jsonpOrJson(e, { ok: false, error: `Το όνομα "${name}" δεν βρέθηκε` });
      }

      const stored = data.emails[idx];
      const hasEmail = !!stored && String(stored).trim() !== '';

      return jsonpOrJson(e, {
        ok: true,
        hasEmail: hasEmail,
        maskedEmail: hasEmail ? maskEmail(stored) : null
      });
    }

    return jsonpOrJson(e, buildJsonResponse());
  } catch (error) {
    return jsonpOrJson(e, {
      ok: false,
      error: error.toString(),
      message: 'Use the GitHub Pages URL for faster access'
    });
  }
}

function doPost(e) {
  try {
    const params = JSON.parse(e.postData.contents);
    const name = params.name;
    const email = params.email;

    if (!name || !email) {
      throw new Error('Απαιτούνται οι παράμετροι name και email');
    }

    const ss = SpreadsheetApp.openById(getSpreadsheetId());
    const sheet = ss.getSheetByName(SHEET_NAME);
    const data = sheet.getDataRange().getValues();

    const names = data[1].slice(1);
    const nameIndex = names.indexOf(name);

    if (nameIndex === -1) {
      throw new Error(`Το όνομα "${name}" δεν βρέθηκε`);
    }

    sheet.getRange(1, nameIndex + 2).setValue(email);

    // Το email ΕΧΕΙ ήδη γραφτεί. Αν το GitHub sync αποτύχει, δεν το ακυρώνει -
    // θα το πιάσει το επόμενο trigger, οπότε δεν το αναφέρουμε ως αποτυχία.
    try {
      Utilities.sleep(1000);
      updateGitHubFile();
    } catch (syncError) {
      Logger.log(`Το email αποθηκεύτηκε αλλά το GitHub sync απέτυχε: ${syncError}`);
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      message: `Το email για το άτομο "${name}" ενημερώθηκε`
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      error: error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// ============================================
// EMAIL NOTIFICATIONS
// ============================================
// Το checkbox στο site υπόσχεται ενημέρωση ΚΑΘΕ ΕΞΑΜΗΝΟ, αλλά το periodicCheck
// τρέχει κάθε μήνα — οπότε κρατάμε ποιο εξάμηνο έχει ήδη ειδοποιηθεί και τα
// υπόλοιπα 5 περάσματα δεν στέλνουν τίποτα.
// force = true μόνο για χειροκίνητο ξαναστείλιμο (forceSendEmailsNow).
// Υπολογίζει τι χρωστάει ο καθένας. ΔΕΝ στέλνει τίποτα — το χρησιμοποιούν και
// το preview και η πραγματική αποστολή, ώστε να μη γίνεται ποτέ preview κάτι
// διαφορετικό από αυτό που θα σταλεί.
function buildReminders() {
  const data = readSheetData();
  const currentPeriod = getCurrentPeriod();
  const currentKey = periodKey(currentPeriod);
  const reminders = [];

  data.names.forEach((name, idx) => {
    const email = data.emails[idx];

    if (!email || email.toString().trim() === '') {
      return;
    }

    let totalOwed = 0;
    const owedPeriods = [];

    data.periods.forEach(period => {
      const p = periodFromCell(period.date);

      // Το τρέχον εξάμηνο ΧΡΩΣΤΙΕΤΑΙ ήδη (πληρώνεται στην αρχή του), γι' αυτό
      // <= και όχι <. Μόνο τα μελλοντικά εξάμηνα εξαιρούνται. Ίδια συμπεριφορά
      // με το default του site ("να συμπεριληφθεί και το τρέχον εξάμηνο": ναι).
      if (periodKey(p) > currentKey) return;

      const paid = period.payments[idx];
      if (paid === 1 || paid === '1') return;

      const cost = getCostForPeriod(period.date);
      totalOwed += cost;
      owedPeriods.push({
        label: formatPeriod(p),
        cost: cost
      });
    });

    if (totalOwed > 0) {
      reminders.push({
        memberIndex: idx,
        name: name,
        email: String(email).trim(),
        totalOwed: totalOwed,
        owedPeriods: owedPeriods
      });
    }
  });

  return { currentPeriod: currentPeriod, reminders: reminders };
}

function checkAndSendEmails(force) {
  const props = PropertiesService.getScriptProperties();
  const currentPeriod = getCurrentPeriod();
  const currentKey = periodKey(currentPeriod);
  const lastEmailedKey = props.getProperty(PROP_LAST_EMAIL_PERIOD);

  Logger.log(`Τρέχον εξάμηνο: ${formatPeriod(currentPeriod)}`);

  if (!force && lastEmailedKey === String(currentKey)) {
    Logger.log('ℹ️ Έχουν ήδη σταλεί emails για αυτό το εξάμηνο - skip');
    return;
  }

  let allSent = true;
  buildReminders().reminders.forEach(r => {
    const sentKey = `${PROP_REMINDER_SENT_PREFIX}${currentKey}:${r.memberIndex}`;
    const legacyKey = `${PROP_REMINDER_SENT_PREFIX}${currentKey}:${r.name}`;
    if (!force) {
      if (props.getProperty(sentKey) === '1') {
        if (props.getProperty(legacyKey) === '1') props.deleteProperty(legacyKey);
        return; // this member already got this semester's reminder; retry only failures
      }
      if (props.getProperty(legacyKey) === '1') {
        // Previous deploy keyed by name; migrate the first matching member and clean up.
        props.setProperty(sentKey, '1');
        props.deleteProperty(legacyKey);
        return;
      }
    }
    if (sendPaymentReminderEmail(r.name, r.email, r.totalOwed, r.owedPeriods)) {
      props.setProperty(sentKey, '1');
    } else {
      allSent = false;
    }
  });

  // Μαρκάρουμε το εξάμηνο ως "έγινε" μόνο όταν όλα τα email στάλθηκαν, αλλιώς
  // το επόμενο πέρασμα ξαναδοκιμάζει μόνο όσα απέτυχαν χωρίς να στείλει ξανά
  // στους υπόλοιπους. Χωρίς χρέη (κανένα reminder) μαρκάρουμε κανονικά.
  if (allSent) {
    props.setProperty(PROP_LAST_EMAIL_PERIOD, String(currentKey));
  } else {
    Logger.log('⚠️ Κάποια emails απέτυχαν - θα ξαναδοκιμαστούν στο επόμενο πέρασμα');
  }
}

const REMINDER_SUBJECT = 'Υπενθύμιση Πληρωμής Spotify Family';

function buildReminderBody(name, totalOwed, owedPeriods) {
  let body = `Γεια σου ${name},\n\n`;
  body += `Σύμφωνα με τα αρχεία μας, χρωστάς συνολικά ${totalOwed}€ για τα παρακάτω εξάμηνα:\n\n`;

  owedPeriods.forEach(period => {
    body += `- ${period.label}: ${period.cost}€\n`;
  });

  body += `\nΠαρακαλούμε να προβείς στην πληρωμή το συντομότερο δυνατό.\n\n`;
  body += `Ευχαριστούμε!`;

  return body;
}

function sendPaymentReminderEmail(name, email, totalOwed, owedPeriods) {
  try {
    MailApp.sendEmail(email, REMINDER_SUBJECT, buildReminderBody(name, totalOwed, owedPeriods));
    Logger.log(`Email στάλθηκε στο ${name} (${email}) για ${totalOwed}€`);
    return true;
  } catch (error) {
    Logger.log(`ΣΦΑΛΜΑ κατά την αποστολή email στο ${name}: ${error}`);
    return false;
  }
}

// ============================================
// CLEANUP & NEW PERIOD
// ============================================
function cleanupAndCreateNewPeriod() {
  const ss = SpreadsheetApp.openById(getSpreadsheetId());
  const sheet = ss.getSheetByName(SHEET_NAME);
  const data = sheet.getDataRange().getValues();

  const currentPeriod = getCurrentPeriod();
  const fullyPaidPeriods = [];

  for (let i = 2; i < data.length; i++) {
    const dateStr = data[i][0];
    if (!dateStr) continue;

    const payments = data[i].slice(1);
    const allPaid = payments.every(p => p === 1 || p === '1');

    if (allPaid) {
      fullyPaidPeriods.push({
        row: i,
        date: dateStr
      });
    }
  }

  if (fullyPaidPeriods.length > 2) {
    const toDelete = fullyPaidPeriods.slice(0, fullyPaidPeriods.length - 2);

    toDelete.reverse().forEach(period => {
      sheet.deleteRow(period.row + 1);
    });
  }

  const nextPeriod = getNextPeriod(currentPeriod);

  // Σύγκριση σε periodKey, όχι string vs Date: το sheet επιστρέφει Date objects,
  // οπότε ένα includes() με string δεν ταίριαζε ΠΟΤΕ και πρόσθετε διπλή γραμμή
  // σε κάθε εκτέλεση.
  const updatedData = sheet.getDataRange().getValues();
  const existingKeys = updatedData
    .slice(2)
    .map(row => row[0])
    .filter(cell => cell)
    .map(cell => periodKey(periodFromCell(cell)));

  if (existingKeys.indexOf(periodKey(nextPeriod)) === -1) {
    const numMembers = updatedData[1].length - 1;
    // Γράφουμε πραγματικό Date ώστε όλες οι γραμμές να έχουν ίδιο τύπο.
    const newRow = [periodToDate(nextPeriod), ...Array(numMembers).fill(0)];
    sheet.appendRow(newRow);
    Logger.log(`Προστέθηκε νέο εξάμηνο: ${formatPeriod(nextPeriod)}`);
  }
}

// ============================================
// PERIODIC CHECK
// ============================================
function periodicCheck() {
  Logger.log('=== ΕΝΑΡΞΗ ΠΕΡΙΟΔΙΚΟΥ ΕΛΕΓΧΟΥ ===');

  try {
    checkAndSendEmails();
    cleanupAndCreateNewPeriod();

    // Ενημερώνουμε το GitHub αν έχει αλλάξει το sheet
    checkSheetAndUpdateGitHub();

    Logger.log('=== ΟΛΟΚΛΗΡΩΣΗ ΠΕΡΙΟΔΙΚΟΥ ΕΛΕΓΧΟΥ ===');
  } catch (error) {
    // Ξαναπετάμε ώστε το trigger να μετρήσει ως αποτυχία και να έρθει
    // ειδοποίηση. Σκέτο log σε μηνιαίο trigger = αόρατη βλάβη.
    Logger.log(`ΣΦΑΛΜΑ: ${error}`);
    throw error;
  }
}

// ============================================
// TRIGGERS SETUP
// ============================================
function setupAllTriggers() {
  // Καθαρίζουμε παλιά triggers
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(trigger => ScriptApp.deleteTrigger(trigger));

  // 1. Monthly check (1η του μήνα)
  ScriptApp.newTrigger('periodicCheck')
    .timeBased()
    .onMonthDay(1)
    .atHour(9)
    .create();
  Logger.log('✅ Monthly trigger setup');

  // 2. Έλεγχος για αλλαγές κάθε 15 λεπτά
  ScriptApp.newTrigger('checkSheetAndUpdateGitHub')
    .timeBased()
    .everyMinutes(15)
    .create();
  Logger.log('✅ Sheet check trigger (κάθε 15 λεπτά)');

  // 3. On Edit trigger (χειροκίνητα - βλέπε παρακάτω)
  Logger.log('ℹ️ Για on-edit trigger: Extensions → Apps Script → Triggers → Add Trigger');
  Logger.log('   Function: onSheetEdit');
  Logger.log('   Event source: From spreadsheet');
  Logger.log('   Event type: On edit');
}

// ============================================
// TESTING
// ============================================
function testGitHubUpdate() {
  updateGitHubFile();
}

// ΣΤΕΛΝΕΙ ΜΗΔΕΝ EMAIL. Τυπώνει ακριβώς ποιος θα λάβει και τι θα γράφει, ώστε να
// το ελέγξεις πριν φύγει οτιδήποτε. Τρέξε ΠΑΝΤΑ αυτό πρώτα.
function previewEmails() {
  const result = buildReminders();

  Logger.log(`Τρέχον εξάμηνο: ${formatPeriod(result.currentPeriod)}`);
  Logger.log(`Θα σταλούν ${result.reminders.length} email(s) — ΚΑΝΕΝΑ δεν έφυγε τώρα.`);

  result.reminders.forEach(r => {
    Logger.log(`\n--- ΠΡΟΣ: ${r.name} <${r.email}> (${r.totalOwed}€) ---`);
    Logger.log(`Θέμα: ${REMINDER_SUBJECT}`);
    Logger.log(buildReminderBody(r.name, r.totalOwed, r.owedPeriods));
  });

  if (result.reminders.length === 0) {
    Logger.log('Κανείς δεν χρωστάει ή κανείς δεν έχει καταχωρημένο email.');
  }
}

// Στέλνει ΠΡΑΓΜΑΤΙΚΟ email σε ΕΝΑ μόνο άτομο, στη διεύθυνση που έχει το sheet.
// Δεν πειράζει το PROP_LAST_EMAIL_PERIOD, οπότε η κανονική εξαμηνιαία αποστολή
// θα γίνει κανονικά αργότερα.
function sendReminderToOnePerson(name) {
  const match = buildReminders().reminders.filter(r => r.name === name)[0];

  if (!match) {
    Logger.log(`Ο/Η "${name}" δεν χρωστάει ή δεν έχει καταχωρημένο email — δεν στάλθηκε τίποτα.`);
    return;
  }

  sendPaymentReminderEmail(match.name, match.email, match.totalOwed, match.owedPeriods);
}

// Βολικό wrapper: άλλαξε το όνομα αν θες να δοκιμάσεις άλλο άτομο.
function testSendToEirini() {
  sendReminderToOnePerson('Ειρήνη');
}

// Στέλνει ΣΕ ΟΛΟΥΣ όσους χρωστάνε, αγνοώντας ότι το εξάμηνο έχει ήδη
// ειδοποιηθεί. Μαρκάρει το εξάμηνο ως "έγινε".
function forceSendEmailsNow() {
  checkAndSendEmails(true);
}

function testSheetCheck() {
  Logger.log('Last modified: ' + getSheetLastModified());
  Logger.log('Has been modified: ' + hasSheetBeenModified());
}

// Στέλνει ΜΗΔΕΝ email — τυπώνει μόνο τι θα χρωστούσε ο καθένας, για να
// επαληθεύσεις τα νούμερα πριν φύγει οτιδήποτε.
function testOwedAmounts() {
  const data = readSheetData();
  const currentPeriod = getCurrentPeriod();
  const currentKey = periodKey(currentPeriod);

  Logger.log(`Τρέχον εξάμηνο: ${formatPeriod(currentPeriod)}`);

  data.names.forEach((name, idx) => {
    let totalOwed = 0;
    const labels = [];

    data.periods.forEach(period => {
      const p = periodFromCell(period.date);
      if (periodKey(p) > currentKey) return;

      const paid = period.payments[idx];
      if (paid === 1 || paid === '1') return;

      const cost = getCostForPeriod(period.date);
      totalOwed += cost;
      labels.push(`${formatPeriod(p)}=${cost}€`);
    });

    Logger.log(`${name}: ${totalOwed}€  [${labels.join(', ')}]`);
  });
}
