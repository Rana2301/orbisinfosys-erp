# orbisinfosys-erp


# ERP Management System – Web Application

A centralized **ERP (Enterprise Resource Planning) web application** designed to manage daily office operations, employee attendance, work calls, job assignments, and real-time status tracking from a single platform.

## Core Features

### 1. Daily Employee Attendance
- Daily employee attendance management.
- Employees can punch attendance through the **office Wi-Fi punching system**.
- Attendance is linked with the employee and date/time.
- Track Present, Absent, Late, and other attendance statuses.
- Admin/management can view daily and historical attendance records.
- Prevent unauthorized attendance punching from outside the office network.

### 2. Daily Work / Call List
- Create and manage the **daily work call list** from the ERP.
- Add customer/job details, required work, priority, location, contact information, and scheduled date.
- Maintain all daily calls in one centralized dashboard.
- Track pending, assigned, in-progress, completed, cancelled, and follow-up calls.

### 3. Call Assignment
- Assign individual work calls/jobs to specific employees or team members.
- Employees can view their assigned calls directly from their dashboard.
- Assignment details include customer information, job requirements, priority, deadline, and notes.
- Reassign calls when required.
- Maintain a complete history of call assignments.

### 4. Google Sheets Synchronization
- Synchronize the daily call list with **Google Sheets**.
- Changes made in the ERP can be synchronized with the connected Google Sheet.
- Use Google Sheets for additional reporting, sharing, and management purposes.
- Maintain structured data between the ERP and Google Sheets while avoiding unnecessary duplicate data entry.

### 5. In-App Notifications
- Real-time in-app notifications for important activities.
- Notify employees when a new call/job is assigned.
- Notify employees when an assigned job is updated or its priority changes.
- Notify management when a job status changes.
- Notifications for pending, overdue, completed, or follow-up calls.
- Provide a notification history so users can review previous alerts.

### 6. Job Call Status Tracking
Each assigned call can have a clear status workflow, such as:

**Created → Assigned → Accepted → In Progress → On Hold → Completed → Verified/Closed**

- Employees update the status of their assigned jobs.
- Management can monitor job progress in real time.
- Record status-change date/time and responsible employee.
- Maintain job history and activity logs for accountability.

### 7. Management Dashboard
The ERP dashboard provides a quick overview of daily operations, including:

- Total employees
- Today's attendance
- Present/absent employees
- Total calls/jobs
- Assigned calls
- Pending calls
- In-progress calls
- Completed calls
- Overdue calls
- Follow-up calls
- Employee-wise workload
- Daily/weekly/monthly performance reports

## Main Objective

The main objective of this ERP system is to **digitize and centralize daily office operations**. Instead of managing attendance, work calls, assignments, status updates, and Google Sheets separately, the system provides one connected platform where management and employees can work together efficiently.

The system will improve **attendance accuracy, work allocation, employee accountability, job tracking, communication, reporting, and overall operational efficiency**.

## Proposed User Flow

**Admin/Management**
→ Create daily work/call list  
→ Assign calls to employees  
→ Monitor attendance  
→ Monitor job progress  
→ Receive status notifications  
→ Verify completed work  
→ Generate reports

**Employee**
→ Punch attendance through office Wi-Fi  
→ Login to ERP  
→ Receive assigned calls  
→ View customer/job details  
→ Accept/start the job  
→ Update job status  
→ Complete the assigned work  
→ Submit/update final status

**Google Sheets**
→ Daily call data synchronization  
→ Management/reporting access  
→ Data updates between ERP and Google Sheets

## Key Goal

Build a **production-ready ERP web application** that provides real-time attendance, work-call management, employee assignment, job-status tracking, notifications, and Google Sheets synchronization in a single secure and easy-to-use system.
