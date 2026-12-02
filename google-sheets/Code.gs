const SPREADSHEET_ID = '1-FgD8z_rhi-cB51CUBOVy0PfmpucXfJb_HmegXX4W54'
const SHEET_NAME = 'Live Results'
const TOMBSTONE_SHEET_NAME = 'Sync Tombstones'
const ITEM_COUNT = 80
const VISIBLE_COLUMN_COUNT = ITEM_COUNT + 6
const SESSION_KEY_COLUMN = VISIBLE_COLUMN_COUNT + 1
const UPDATED_AT_COLUMN = VISIBLE_COLUMN_COUNT + 2
const PARTICIPANT_KEY_COLUMN = VISIBLE_COLUMN_COUNT + 3
const STARTED_AT_COLUMN = VISIBLE_COLUMN_COUNT + 4
const HEADERS = [
  'Subject No',
  'Mode',
  'Status',
  ...Array.from({ length: ITEM_COUNT }, (_, index) => `Item ${index + 1} Time Taken (seconds)`),
  'Answered',
  'Total Questions',
  'Score',
  'Sync Session ID',
  'Sync Updated At',
  'Sync Participant ID',
  'Sync Started At',
]

function doPost(event) {
  const properties = PropertiesService.getScriptProperties()
  const expectedToken = properties.getProperty('SHEETS_WEBHOOK_TOKEN')
  const payload = JSON.parse(event.postData.contents)
  if (!expectedToken || payload.token !== expectedToken) {
    return jsonResponse({ ok: false, error: 'Unauthorized' })
  }

  const record = payload.record
  if (!record || !record.session_id) {
    return jsonResponse({ ok: false, error: 'Missing assessment session' })
  }

  const lock = LockService.getScriptLock()
  lock.waitLock(30000)
  try {
    const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID)
    const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME)
    const tombstones = spreadsheet.getSheetByName(TOMBSTONE_SHEET_NAME) || spreadsheet.insertSheet(TOMBSTONE_SHEET_NAME)
    ensureSheetLayout(sheet)
    if (tombstones.getLastRow() === 0) {
      tombstones.appendRow(['Deleted Session ID'])
      tombstones.hideSheet()
    }

    const tombstoneIds = tombstones.getLastRow() > 1
      ? tombstones.getRange(2, 1, tombstones.getLastRow() - 1, 1).getDisplayValues().flat()
      : []
    if (payload.deleted) {
      const deleteIndex = sheet.getLastRow() > 1
        ? sheet.getRange(2, SESSION_KEY_COLUMN, sheet.getLastRow() - 1, 1).getDisplayValues().flat().indexOf(record.session_id)
        : -1
      if (deleteIndex >= 0) sheet.deleteRow(deleteIndex + 2)
      if (!tombstoneIds.includes(record.session_id)) tombstones.appendRow([record.session_id])
      reassignSubjectNumbers(sheet)
      return jsonResponse({ ok: true, deleted: true })
    }
    if (payload.action === 'resend') {
      const resultRows = sheet.getLastRow() > 1
        ? sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues()
        : []
      const alreadyExists = resultRows.some((row) => (
        row[1] === record.mode
        && String(row[PARTICIPANT_KEY_COLUMN - 1] ?? '') === String(record.participant_id ?? '')
      ))
      if (alreadyExists) return jsonResponse({ ok: true, already_exists: true })
      if (tombstoneIds.includes(record.session_id)) {
        return jsonResponse({ ok: false, error: 'This deleted session cannot be restored.' })
      }

      sheet.getRange(sheet.getLastRow() + 1, 1, 1, HEADERS.length).setValues([buildResultRow(record)])
      reassignSubjectNumbers(sheet)
      return jsonResponse({ ok: true, sent: true })
    }
    if (tombstoneIds.includes(record.session_id)) {
      return jsonResponse({ ok: true, skipped: 'Session was deleted' })
    }

    const lastRow = sheet.getLastRow()
    const sessionIds = lastRow > 1
      ? sheet.getRange(2, SESSION_KEY_COLUMN, lastRow - 1, 1).getDisplayValues().flat()
      : []
    const existingIndex = sessionIds.indexOf(record.session_id)
    const rowNumber = existingIndex < 0 ? lastRow + 1 : existingIndex + 2

    if (existingIndex >= 0) {
      const existingUpdatedAt = sheet.getRange(rowNumber, UPDATED_AT_COLUMN).getValue()
      const existingTime = Date.parse(existingUpdatedAt)
      const incomingTime = Date.parse(record.updated_at)
      if (Number.isFinite(existingTime) && Number.isFinite(incomingTime) && incomingTime < existingTime) {
        return jsonResponse({ ok: true, skipped: 'Stale event' })
      }
    }

    sheet.getRange(rowNumber, 1, 1, HEADERS.length).setValues([buildResultRow(record)])
    reassignSubjectNumbers(sheet)
    return jsonResponse({ ok: true, updated: true })
  } finally {
    lock.releaseLock()
  }
}

function migrateExistingResults() {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID)
  const sheet = spreadsheet.getSheetByName(SHEET_NAME)
  if (!sheet) throw new Error(`Sheet tab "${SHEET_NAME}" was not found`)
  ensureSheetLayout(sheet)
  reassignSubjectNumbers(sheet)
}

function ensureSheetLayout(sheet) {
  const requiredColumns = HEADERS.length
  const availableColumns = sheet.getMaxColumns()
  if (availableColumns < requiredColumns) {
    sheet.insertColumnsAfter(availableColumns, requiredColumns - availableColumns)
  }

  const lastRow = sheet.getLastRow()
  if (lastRow === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
  } else {
    const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0]
    if (existingHeaders[0] === 'Session ID') {
      const previousRows = lastRow > 1
        ? sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues()
        : []
      const migratedRows = previousRows.map((row) => {
        let answers = []
        try {
          answers = JSON.parse(row[10] || '[]')
        } catch {
          answers = []
        }
        return buildResultRow({
          session_id: row[0],
          participant_id: row[1],
          mode: row[2],
          status: row[3],
          total_questions: row[5],
          score: row[6],
          answers,
          started_at: row[7],
          updated_at: row[8],
        })
      })
      sheet.clearContents()
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
      if (migratedRows.length > 0) {
        sheet.getRange(2, 1, migratedRows.length, HEADERS.length).setValues(migratedRows)
      }
    } else {
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
    }
  }

  sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), 1).setNumberFormat('@')
  sheet.getRange(1, SESSION_KEY_COLUMN, Math.max(sheet.getLastRow(), 1), 4).setNumberFormat('@')
  sheet.setFrozenRows(1)
  sheet.setFrozenColumns(1)
  sheet.hideColumns(SESSION_KEY_COLUMN, 4)
}

function buildResultRow(record) {
  const itemTimes = new Array(ITEM_COUNT).fill('')
  const answers = Array.isArray(record.answers) ? record.answers : []
  answers.forEach((answer) => {
    const questionNumber = Number(answer.questionNumber)
    if (questionNumber >= 1 && questionNumber <= ITEM_COUNT) {
      itemTimes[questionNumber - 1] = answer.secondsSpent ?? ''
    }
  })
  return [
    '',
    record.mode ?? '',
    record.status ?? '',
    ...itemTimes,
    answers.length,
    record.total_questions ?? ITEM_COUNT,
    record.score ?? '',
    record.session_id ?? '',
    record.updated_at ?? '',
    record.participant_id ?? '',
    record.started_at ?? '',
  ]
}

function reassignSubjectNumbers(sheet) {
  const lastRow = sheet.getLastRow()
  if (lastRow <= 1) return

  const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues()
  const firstStartedAtByModeAndId = new Map()
  rows.forEach((row) => {
    const mode = row[1]
    const participantId = String(row[PARTICIPANT_KEY_COLUMN - 1] ?? '')
    if (!mode || !participantId) return
    const key = `${mode}:${participantId}`
    const startedAt = new Date(row[STARTED_AT_COLUMN - 1]).getTime()
    const current = firstStartedAtByModeAndId.get(key)
    if (current === undefined || (Number.isFinite(startedAt) && startedAt < current)) {
      firstStartedAtByModeAndId.set(key, Number.isFinite(startedAt) ? startedAt : Number.MAX_SAFE_INTEGER)
    }
  })

  const subjectNumberByModeAndId = new Map()
  ;['timed', 'untimed'].forEach((mode) => {
    const participants = [...firstStartedAtByModeAndId.entries()]
      .filter(([key]) => key.startsWith(`${mode}:`))
      .sort((left, right) => left[1] - right[1])
    participants.forEach(([key], index) => subjectNumberByModeAndId.set(key, index + 1))
  })

  rows.forEach((row) => {
    const mode = row[1]
    const participantId = String(row[PARTICIPANT_KEY_COLUMN - 1] ?? '')
    row[0] = subjectNumberByModeAndId.get(`${mode}:${participantId}`) ?? ''
  })
  sheet.getRange(2, 1, rows.length, 1).setValues(rows.map((row) => [row[0]]))
}

function jsonResponse(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON)
}
