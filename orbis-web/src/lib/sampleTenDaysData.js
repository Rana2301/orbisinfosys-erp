import { formatDateOnly } from './time.js';

const SCENARIOS = [
  {
    customer_name: 'Apex Diagnostics',
    customer_phone: '+91 98111 44556',
    customer_address: 'MG Road, Suite 204',
    device_category: 'CCTV',
    device_categories: ['CCTV'],
    device_brand_model: 'Hikvision 8CH NVR',
    issue_description: 'Camera 3 & 4 no video signal after power surge',
    call_type: 'onsite',
    priority: 'high',
    diagnosis: 'Faulty BNC balun & 12V SMPS adapter',
    resolution_notes: 'Replaced 12V power supply and re-crimped BNC connectors.',
    device_serial_no: 'HIK-NVR-4410',
    part: {
      part_name: '12V 5A CCTV SMPS Power Supply',
      material_number: 'MAT-SMPS-12V',
      replaced_part_serial: 'SN-SMPS-9012',
      old_part_serial: 'SN-SMPS-4401',
      quantity: 1,
    },
    warranty_covered: false,
  },
  {
    customer_name: 'Rohan Kulkarni',
    customer_phone: '+91 97654 33210',
    customer_address: 'In-Store Dropoff',
    device_category: 'Laptop',
    device_categories: ['Laptop'],
    device_brand_model: 'Dell Latitude 5420',
    issue_description: 'OS boot failure, needs SSD replacement & data recovery',
    call_type: 'in_store',
    priority: 'medium',
    diagnosis: 'Bad NAND blocks on existing NVMe SSD',
    resolution_notes: 'Installed 512GB NVMe SSD, cloned OS & verified SMART health.',
    device_serial_no: 'DL5420-99182',
    part: {
      part_name: '512GB NVMe M.2 SSD',
      material_number: 'MAT-SSD-512',
      replaced_part_serial: 'SN-CRU-88421',
      old_part_serial: 'SN-OLD-22019',
      quantity: 1,
    },
    warranty_covered: false,
  },
  {
    customer_name: 'Starlight Textiles',
    customer_phone: '+91 99220 77889',
    customer_address: 'Industrial Estate Phase 2',
    device_category: 'Networking',
    device_categories: ['Networking'],
    device_brand_model: 'MikroTik RB3011 + 24P Switch',
    issue_description: 'Intermittent VLAN packet loss on warehouse floor',
    call_type: 'amc',
    priority: 'urgent',
    diagnosis: 'Corrupted Cat6 patch uplink & spanning-tree loop',
    resolution_notes: 'Replaced Cat6 uplink patch cord and configured RSTP priority.',
    device_serial_no: 'MT-RB3011-772',
    part: {
      part_name: 'Cat6 Shielded Patch Cord 3m',
      material_number: 'MAT-CAT6-3M',
      replaced_part_serial: 'SN-CAT6-3109',
      old_part_serial: 'N/A',
      quantity: 2,
    },
    warranty_covered: true,
  },
  {
    customer_name: 'Mehta Dental Clinic',
    customer_phone: '+91 98250 66112',
    customer_address: 'Station Road, 1st Floor',
    device_category: 'Computer, Printer',
    device_categories: ['Computer', 'Printer'],
    device_brand_model: 'HP ProDesk 400 + LaserJet M126nw',
    issue_description: 'Reception PC slow + printer paper jam on tray 1',
    call_type: 'onsite',
    priority: 'medium',
    diagnosis: 'Low RAM bottleneck and worn pickup roller',
    resolution_notes: 'Upgraded 16GB DDR4 RAM and cleaned/replaced pickup roller.',
    device_serial_no: 'HP-PD400-1182',
    part: {
      part_name: '16GB DDR4 3200MHz RAM',
      material_number: 'MAT-RAM-16G',
      replaced_part_serial: 'SN-KNG-77120',
      old_part_serial: 'SN-OLD-8812',
      quantity: 1,
    },
    warranty_covered: false,
  },
  {
    customer_name: 'Navrang Jewellers',
    customer_phone: '+91 98980 12345',
    customer_address: 'Main Bazaar Chowk',
    device_category: 'CCTV',
    device_categories: ['CCTV'],
    device_brand_model: 'CP Plus 16CH DVR',
    issue_description: 'Hard disk beep warning & playback not recording',
    call_type: 'onsite',
    priority: 'high',
    diagnosis: 'Surveillance HDD SMART failure',
    resolution_notes: 'Installed 2TB Surveillance HDD and formatted recording partition.',
    device_serial_no: 'CPP-16CH-5501',
    part: {
      part_name: '2TB Surveillance HDD',
      material_number: 'MAT-HDD-2TB',
      replaced_part_serial: 'SN-WD-20091',
      old_part_serial: 'SN-OLD-20011',
      quantity: 1,
    },
    warranty_covered: false,
  },
  {
    customer_name: 'Kiran Patel',
    customer_phone: '+91 97240 55890',
    customer_address: 'In-Store Dropoff',
    device_category: 'Laptop',
    device_categories: ['Laptop'],
    device_brand_model: 'Lenovo ThinkPad T14',
    issue_description: 'Thermal overheating and fan noise during calls',
    call_type: 'in_store',
    priority: 'low',
    diagnosis: 'Dry thermal paste and dust-clogged heatsink',
    resolution_notes: 'Cleaned cooling fins and reapplied Arctic MX-4 thermal paste.',
    device_serial_no: 'LEN-T14-3391',
    part: null,
    warranty_covered: true,
  },
  {
    customer_name: 'Shreeji Logistics',
    customer_phone: '+91 99099 34120',
    customer_address: 'GIDC Plot 48',
    device_category: 'Networking, IT Accessories',
    device_categories: ['Networking', 'IT Accessories'],
    device_brand_model: 'TP-Link Omada AP + APC 600VA UPS',
    issue_description: 'Billing desk UPS backup failing on power cut',
    call_type: 'onsite',
    priority: 'high',
    diagnosis: 'Degraded 12V 7Ah sealed lead-acid battery',
    resolution_notes: 'Replaced 12V 7Ah UPS battery and verified 20-minute backup.',
    device_serial_no: 'APC-600-8910',
    part: {
      part_name: '12V 7Ah UPS Battery',
      material_number: 'MAT-BAT-7AH',
      replaced_part_serial: 'SN-EXD-7704',
      old_part_serial: 'SN-EXD-1102',
      quantity: 1,
    },
    warranty_covered: false,
  },
  {
    customer_name: 'Vyas Hospital',
    customer_phone: '+91 98245 77100',
    customer_address: 'Ankleshwar Highway',
    device_category: 'Computer',
    device_categories: ['Computer'],
    device_brand_model: 'Dell OptiPlex 3090',
    issue_description: 'No display on OPD billing terminal',
    call_type: 'amc',
    priority: 'urgent',
    diagnosis: 'Loose CMOS & oxidized RAM slot',
    resolution_notes: 'Cleaned DIMM contacts, replaced CMOS cell & tested POST.',
    device_serial_no: 'OPT-3090-6142',
    part: null,
    warranty_covered: true,
  },
];

function buildIstDate(ddMmYyyy, timeStr) {
  const [dd, mm, yyyy] = ddMmYyyy.split('-');
  return new Date(`${yyyy}-${mm}-${dd}T${timeStr}+05:30`);
}

function getDateDaysAgo(anchorDate, daysAgo) {
  const base = new Date(anchorDate.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  const ddMmYyyy = formatDateOnly(base);
  const [, mm, yyyy] = ddMmYyyy.split('-');
  return {
    dateStr: ddMmYyyy,
    monthKey: `${mm}-${yyyy}`,
  };
}

/**
 * Generates 10 consecutive days of realistic operational data
 * (25 daily_calls, ~21 service_tech_logs, and 20 attendance_logs),
 * staying well within SPARK_QUERY_LIMIT (50) per collection.
 */
export function buildTenDaysAnalysisDataset(users = [], anchorDate = new Date()) {
  const activeEngineers = users.filter(
    (u) => u.status === 'active' && u.role === 'engineer'
  );
  const activeAdmins = users.filter(
    (u) => u.status === 'active' && ['admin', 'sub_admin'].includes(u.role)
  );
  const staffForAttendance =
    activeEngineers.length > 0
      ? activeEngineers.slice(0, 2)
      : activeAdmins.length > 0
        ? activeAdmins.slice(0, 2)
        : [
            {
              uid: 'demo-eng-1',
              name: 'Rahul Sharma',
              employee_code: 'ORB-ENG-01',
              role: 'engineer',
            },
            {
              uid: 'demo-eng-2',
              name: 'Priya Nair',
              employee_code: 'ORB-ENG-02',
              role: 'engineer',
            },
          ];

  const assignees =
    activeEngineers.length > 0
      ? activeEngineers
      : staffForAttendance;

  const daily_calls = [];
  const service_tech_logs = [];
  const attendance_logs = [];

  let seq = 101;

  for (let daysAgo = 9; daysAgo >= 0; daysAgo -= 1) {
    const { dateStr, monthKey } = getDateDaysAgo(anchorDate, daysAgo);
    const callTimes = daysAgo === 0 ? ['09:20:00', '11:45:00', '14:15:00', '16:30:00'] : ['10:15:00', '15:40:00'];

    for (let cIdx = 0; cIdx < callTimes.length; cIdx += 1) {
      const scenario = SCENARIOS[(seq + cIdx) % SCENARIOS.length];
      const eng = assignees[(seq + cIdx) % assignees.length];
      const ticketNo = `ORB-2026-${String(seq).padStart(3, '0')}`;
      seq += 1;

      const callTime = callTimes[cIdx];
      const createdAt = buildIstDate(dateStr, callTime);

      // Keep older days Completed so they don't flood rollover; today has all 3 statuses for testing
      let status = 'Completed';
      let pendingReason = '';
      if (daysAgo === 0) {
        if (cIdx === 3) {
          status = 'Pending';
          pendingReason = 'Awaiting customer confirmation on spare quote';
        } else if (cIdx === 2) {
          status = 'In Progress';
        } else if (cIdx === 1) {
          status = 'Pending';
          pendingReason = 'Dispatched — engineer en route';
        }
      }

      const isCompleted = status === 'Completed';
      const completedTime = isCompleted
        ? `${String(Math.min(20, Number(callTime.slice(0, 2)) + 2)).padStart(2, '0')}:10:00`
        : '';
      const completedAt = isCompleted ? buildIstDate(dateStr, completedTime) : null;
      const partsList = isCompleted && scenario.part ? [scenario.part] : [];

      daily_calls.push({
        call_id: ticketNo,
        ticket_no: ticketNo,
        call_date: dateStr,
        call_time: callTime,
        customer_name: scenario.customer_name,
        customer_phone: scenario.customer_phone,
        customer_address: scenario.customer_address,
        device_category: scenario.device_category,
        device_categories: scenario.device_categories,
        device_brand_model: scenario.device_brand_model,
        issue_description: scenario.issue_description,
        priority: scenario.priority,
        call_type: scenario.call_type,
        status,
        pending_reason: pendingReason,
        source: cIdx % 2 === 0 ? 'public_web' : 'admin_portal',
        assigned_engineer_id: daysAgo === 0 && cIdx === 3 ? '' : eng.uid,
        assigned_engineer_name: daysAgo === 0 && cIdx === 3 ? '' : eng.name || eng.email || 'Engineer',
        diagnosis: isCompleted ? scenario.diagnosis : '',
        device_serial_no: isCompleted ? scenario.device_serial_no : '',
        resolution_notes: isCompleted ? scenario.resolution_notes : '',
        warranty_covered: isCompleted ? scenario.warranty_covered : false,
        parts_replaced: partsList,
        parts_used: partsList.map((p) => ({
          part_name: p.part_name,
          material_number: p.material_number,
          serial_number: p.replaced_part_serial,
          old_part_serial: p.old_part_serial,
          quantity: p.quantity,
        })),
        completed_date: completedDateOrEmpty(isCompleted, dateStr),
        completed_time: completedTime,
        ...(completedAt ? { completed_at: completedAt } : {}),
        sheets_synced: false,
        created_at: createdAt,
        updated_at: completedAt || createdAt,
      });

      if (isCompleted) {
        const techLogId = `tech_${ticketNo}`;
        service_tech_logs.push({
          tech_log_id: techLogId,
          call_id: ticketNo,
          ticket_no: ticketNo,
          engineer_id: eng.uid,
          engineer_name: eng.name || eng.email || 'Engineer',
          device_category: scenario.device_category,
          device_serial_no: scenario.device_serial_no,
          diagnosis: scenario.diagnosis,
          action_taken: scenario.resolution_notes,
          parts_replaced: partsList,
          warranty_covered: scenario.warranty_covered,
          completed_date: dateStr,
          completed_time: completedTime,
          completed_at: completedAt,
          logged_at: completedAt,
          created_at: completedAt,
          updated_at: completedAt,
        });
      }
    }

    // Attendance logs for each staff member across all 10 days
    for (let sIdx = 0; sIdx < staffForAttendance.length; sIdx += 1) {
      const emp = staffForAttendance[sIdx];
      const isLate = (daysAgo + sIdx) % 4 === 0;
      const inTime = isLate ? '10:32:00' : '09:52:00';
      const checkInAt = buildIstDate(dateStr, inTime);
      const isTodayActive = daysAgo === 0 && sIdx === 0;
      const outTime = isLate ? '18:45:00' : '18:30:00';
      const checkOutAt = isTodayActive ? null : buildIstDate(dateStr, outTime);
      const workingHours = checkOutAt
        ? Math.round(((checkOutAt.getTime() - checkInAt.getTime()) / 3600000) * 100) / 100
        : 0;

      attendance_logs.push({
        log_id: `${emp.uid}_${dateStr}`,
        engineer_id: emp.uid,
        engineer_name: emp.name || emp.email || 'Staff',
        employee_code: emp.employee_code || '',
        role: emp.role || 'engineer',
        date: dateStr,
        month_key: monthKey,
        check_in_at: checkInAt,
        check_out_at: checkOutAt,
        working_hours: workingHours,
        is_late: isLate,
        late_minutes: isLate ? 17 : 0,
        status: isLate ? 'late' : 'present',
        wifi_verified: true,
        wifi_ssid: 'ORBIS INFOSYS',
        wifi_bssid: 'a4:2b:b0:11:22:33',
        geofence_verified: true,
        source: 'web_wifi_punch',
        sheets_synced: false,
        sheets_synced_out: false,
        created_at: checkInAt,
        updated_at: checkOutAt || checkInAt,
      });
    }
  }

  return {
    daily_calls: daily_calls.reverse(),
    service_tech_logs: service_tech_logs.reverse(),
    attendance_logs: attendance_logs.reverse(),
  };
}

function completedDateOrEmpty(isCompleted, dateStr) {
  return isCompleted ? dateStr : '';
}
