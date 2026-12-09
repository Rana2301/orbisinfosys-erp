import { formatTimestamp } from './time.js';

export const UNIFIED_NOTIFICATION_TEMPLATES = Object.freeze({
  CALL_STATUS_LABELS: {
    template_id: 'CALL_STATUS_LABELS',
    status_labels: ['Pending', 'In Progress', 'Completed'],
  },
  CALL_CREATED: {
    template_id: 'CALL_CREATED',
    title: 'New Service Call: {{ticket_no}}',
    body_template:
      'Orbis Infosys New Call [{{timestamp}}]: Call ID {{ticket_no}} | Customer: {{customer_name}} ({{customer_phone}}) | Issue: {{device_category}} - {{issue_description}} | Assigned To: {{assigned_engineer_name}}.',
  },
  CALL_PENDING_REASON: {
    template_id: 'CALL_PENDING_REASON',
    title: 'Call Pending: {{ticket_no}}',
    body_template:
      'Orbis Infosys Call Update [{{timestamp}}]: Call {{ticket_no}} marked Pending. Reason: {{pending_reason}} | Engineer: {{assigned_engineer_name}}.',
  },
  CALL_COMPLETED: {
    template_id: 'CALL_COMPLETED',
    title: 'Service Call Completed: {{ticket_no}}',
    body_template:
      'Orbis Infosys Update [{{timestamp}}]: Service call {{ticket_no}} for {{customer_name}} ({{device_category}}) has been marked Completed by {{engineer_name}}.',
  },
});

export function interpolateTemplate(templateStr, variables = {}) {
  return String(templateStr || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = variables[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

export function renderUnifiedTemplate(templateId, variables = {}, customTemplates = {}) {
  const tpl =
    customTemplates?.[templateId] || UNIFIED_NOTIFICATION_TEMPLATES[templateId];
  if (!tpl) return null;

  const resolvedVars = {
    timestamp: formatTimestamp(new Date()),
    ...variables,
  };

  return {
    title: interpolateTemplate(tpl.title, resolvedVars),
    message: interpolateTemplate(tpl.body_template, resolvedVars),
  };
}
