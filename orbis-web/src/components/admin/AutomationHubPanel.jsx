import { useState } from 'react';
import {
  MessageSquareText,
  Settings2,
} from 'lucide-react';
import { useOrbisData } from '../../context/useOrbisData';
import { isSpreadsheetEditUrl, isValidAppsScriptUrl } from '../../lib/appsScriptClient';

const EDITABLE_TEMPLATE_IDS = [
  'CALL_CREATED',
  'CALL_PENDING_REASON',
  'CALL_COMPLETED',
];

export function AutomationHubPanel() {
  const {
    officeSettings,
    templates,
    saveOfficeSettings,
    saveNotificationTemplate,
    syncAllDataToSheet,
  } = useOrbisData();

  const [settingsDraft, setSettingsDraft] = useState(null);
  const settingsForm = settingsDraft ?? officeSettings;
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const [selectedTplId, setSelectedTplId] = useState('CALL_CREATED');
  const [tplText, setTplText] = useState(
    templates.CALL_CREATED?.body_template || ''
  );
  const [tplStatus, setTplStatus] = useState('');

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await saveOfficeSettings(settingsForm);
      if (isValidAppsScriptUrl(settingsForm.gas_webhook_url)) {
        syncAllDataToSheet(settingsForm.gas_webhook_url).catch(() => {});
      }
      setSettingsDraft(null);
      setSettingsSaved(true);
    } finally {
      setSavingSettings(false);
    }
  }

  const webhookIsSheetLink = isSpreadsheetEditUrl(settingsForm.gas_webhook_url);
  const webhookValid = isValidAppsScriptUrl(settingsForm.gas_webhook_url);

  async function handleSaveTemplate(e) {
    e.preventDefault();
    setTplStatus('Saving & automating template...');
    await saveNotificationTemplate(selectedTplId, tplText);
    setTplStatus('Template saved & synced across Web, Mobile App & WhatsApp.');
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        {/* Office Attendance & Automation Rules */}
        <div className="orbis-card-light min-w-0 rounded-2xl border border-orbis-blue-200/70 p-3.5 shadow-xs sm:p-5">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 shrink-0 text-orbis-blue-600" />
            <h3 className="text-base font-bold text-ink-800">
              Office Policy, Wi-Fi &amp; Geofence Rules
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Controls shift late-mark grace window, office router verification &amp; automated workflows.
          </p>

          <form onSubmit={handleSaveSettings} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700">Office Branch Name</label>
              <input
                type="text"
                value={settingsForm.office_name}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsForm,
                    office_name: e.target.value,
                  })
                }
                className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700">Shift Start (IST)</label>
              <input
                type="time"
                value={settingsForm.shift_start}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsForm,
                    shift_start: e.target.value,
                  })
                }
                className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700">
                Office Wi-Fi SSID
              </label>
              <input
                type="text"
                value={settingsForm.wifi_ssid}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsForm,
                    wifi_ssid: e.target.value,
                  })
                }
                className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700">
                Router Wi-Fi BSSID
              </label>
              <input
                type="text"
                value={settingsForm.wifi_bssid}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsForm,
                    wifi_bssid: e.target.value,
                  })
                }
                className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700">
                Late Grace (Minutes)
              </label>
              <input
                type="number"
                min="0"
                value={settingsForm.late_grace_minutes}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsForm,
                    late_grace_minutes: Number(e.target.value),
                  })
                }
                className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-700">
                Geofence Radius (m)
              </label>
              <input
                type="number"
                min="10"
                value={settingsForm.geofence_radius_meters}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsForm,
                    geofence_radius_meters: Number(e.target.value),
                  })
                }
                className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Google Apps Script Web App Webhook URL (must end with /exec)
              </label>
              <input
                type="url"
                value={settingsForm.gas_webhook_url || ''}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsForm,
                    gas_webhook_url: e.target.value,
                  })
                }
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs"
              />
              {webhookIsSheetLink && (
                <p className="mt-1.5 wrap-anywhere text-xs font-semibold text-rose-600">
                  That is a Google Sheet view link (docs.google.com). Open Extensions → Apps Script in that sheet, deploy Code.gs as a Web App (Anyone), and paste the https://script.google.com/macros/s/.../exec URL here.
                </p>
              )}
              {!webhookIsSheetLink && settingsForm.gas_webhook_url && !webhookValid && (
                <p className="mt-1.5 wrap-anywhere text-xs font-semibold text-amber-700">
                  URL must look like https://script.google.com/macros/s/.../exec
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:col-span-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={settingsForm.auto_whatsapp_dispatch}
                  onChange={(e) =>
                    setSettingsDraft({
                      ...settingsForm,
                      auto_whatsapp_dispatch: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-orbis-blue-600"
                />
                Broadcast Automated WhatsApp Group Alerts
              </label>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="orbis-btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
              >
                {savingSettings ? 'Saving Policies...' : 'Save Office Automation Policy'}
              </button>
              {settingsSaved && (
                <div className="mt-2 text-xs font-semibold text-emerald-700">
                  Office policy updated in Firestore.
                </div>
              )}
            </div>
          </form>
        </div>

        {/* Single-Source-of-Truth Notification Templates Editor */}
        <div className="orbis-card-light min-w-0 rounded-2xl border border-orbis-gold-200/80 p-3.5 shadow-xs sm:p-5">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-5 w-5 shrink-0 text-orbis-gold-600" />
            <h3 className="text-base font-bold text-ink-800">
              Unified Notification Templates (Web, App &amp; WhatsApp)
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Single source of truth stored in Firestore <code className="font-mono">notification_templates</code> &amp; synced to <code className="font-mono">Code.gs</code>.
          </p>

          <form onSubmit={handleSaveTemplate} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Event Template</label>
              <select
                value={selectedTplId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedTplId(id);
                  setTplText(templates[id]?.body_template || '');
                  setTplStatus('');
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
              >
                {EDITABLE_TEMPLATE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Message Wording (DD-MM-YYYY HH:mm:ss timestamps)
              </label>
              <textarea
                rows={4}
                value={tplText}
                onChange={(e) => setTplText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed"
              />
            </div>

            <button
              type="submit"
              className="orbis-btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
            >
              Save &amp; Sync Unified Template
            </button>

            {tplStatus && (
              <div className="text-xs font-semibold text-orbis-blue-700">{tplStatus}</div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
