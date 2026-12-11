# FixIt – Critical Integration Fixes Needed

## Immediate Priority Fixes

### 1. Remove Mock Data Files
```bash
# These files contain demo/mock data and should be removed
src/services/authDemo.js          # Demo auth helpers
src/services/complaintsData.js    # Mock complaints data
```

### 2. Fix Admin Reports Lint Error ✅ **FIXED**
- Added missing `FileText` import to `AdminReports.jsx`
- File: `src/pages/AdminReports.jsx`

### 3. Clean Up Unused Imports

**Files needing cleanup:**
- `src/pages/AdminComplaints.jsx` - Remove unused: `Loader2`, `updateComplaint`, `deleteComplaint`
- `src/pages/TechnicianDashboard.jsx` - Remove unused: `Loader2`
- `src/pages/TaskHistory.jsx` - Remove unused: `useEffect`, `AlertCircle`, `Loader2`, `getMyTasks`
- `src/pages/CompletedTasks.jsx` - Remove unused: `useEffect`, `AlertCircle`, `Loader2`, `getMyTasks`
- `src/pages/DepartmentPerformance.jsx` - Remove unused: `BarChart3`, `Eye`, `FileText`, `Lock`, `TrendingUp`, `Users`
- `src/pages/AssignedTasks.jsx` - Remove unused: `Loader2`, `updateTaskStatus`
- `src/pages/AdminFeedback.jsx` - Remove unused: `Loader2`
- `src/pages/TaskDetails.jsx` - Remove unused: `useEffect`, `getTaskById`, `updateTaskStatus`
- `src/pages/ManageTechnicians.jsx` - Remove unused function: `getStatusBadgeClass`
- `src/pages/TechnicianPerformance.jsx` - Remove unused: `FileSpreadsheet`

### 4. Remove Unused Variables

**Files needing cleanup:**
- `src/pages/AdminComplaints.jsx` - Remove: `INITIAL_COMPLAINTS_DATA`, `isLoading`, `error`
- `src/pages/UserProfile.jsx` - Remove: `setUserProfile`
- `src/pages/CompletedTasks.jsx` - Remove: `INITIAL_COMPLETED_TASKS`, `setCompletedTasks`
- `src/pages/DepartmentPerformance.jsx` - Remove: `selectedDept`, `setSelectedDept`, `overallResolutionRate`, `categoryTotalOpen`, `maxDeptTotal`, `maxTrendTotal`
- `src/pages/AssignedTasks.jsx` - Remove: `INITIAL_ASSIGNED_TASKS`, `isLoading`, `error`
- `src/pages/AdminFeedback.jsx` - Remove: `isLoading`, `error`

## Backend API Verification Needed

### Endpoints to Test:
1. **Reports API**
   - `GET /api/reports/overview`
   - `GET /api/reports/complaints`
   - `GET /api/reports/technicians`

2. **Feedback API**
   - `POST /api/feedback`
   - `GET /api/feedback/my`
   - `GET /api/feedback`
   - `GET /api/feedback/:id`

3. **Notifications API**
   - `GET /api/notifications/my`
   - `PATCH /api/notifications/:id/read`
   - `PATCH /api/notifications/read-all`
   - `DELETE /api/notifications/:id`

### Test Commands:
```bash
# Start backend server
cd backend
npm run dev

# Test endpoints (using curl or Postman)
curl -H "Authorization: Bearer <token>" http://localhost:5000/api/reports/overview
```

## Frontend-Backend Data Alignment

### ✅ Already Aligned:
- Complaint statuses: `pending`, `approved`, `assigned`, `in-progress`, `resolved`, `rejected`
- Priorities: `low`, `medium`, `high`, `urgent`
- User roles: `user`, `admin`, `technician`, `manager`
- Auth token handling: JWT in `Authorization: Bearer <token>` header

### ⚠️ Need Verification:
- Report data structures match frontend expectations
- Notification payload formats
- Feedback submission response format

## Environment Configuration

### Current Setup:
```env
# Frontend (.env file needed)
VITE_API_BASE_URL=http://localhost:5000/api

# Backend (.env needed for)
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=7d
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
```

### Action Required:
1. Create `.env` files in both frontend and backend
2. Configure MongoDB connection
3. Set JWT secret for production

## Testing Checklist

### Authentication Flow:
- [ ] User registration
- [ ] User login
- [ ] Session restoration
- [ ] Logout
- [ ] Password reset

### Complaint Flow:
- [ ] Submit new complaint
- [ ] View user complaints
- [ ] View complaint details
- [ ] Admin view all complaints
- [ ] Technician assignment
- [ ] Status updates

### Technician Flow:
- [ ] View assigned tasks
- [ ] Update task status
- [ ] View task details

### Admin Flow:
- [ ] View reports
- [ ] Manage users
- [ ] Manage technicians
- [ ] View feedback

## Estimated Effort

### Quick Wins (1-2 hours):
- Remove unused imports/variables
- Delete mock data files
- Fix lint warnings

### Medium Tasks (3-4 hours):
- Test and verify all API endpoints
- Ensure all pages use real API data
- Fix any broken API integrations

### Longer-term (1-2 days):
- Complete end-to-end testing
- Environment configuration
- Production deployment setup

## Success Metrics

### Integration Complete When:
1. All mock data removed
2. All API endpoints tested and working
3. No lint warnings
4. All user flows functional
5. Real data displayed throughout application

## Next Immediate Action:
1. Run `npm run lint` to verify fixes
2. Remove `authDemo.js` and `complaintsData.js`
3. Test backend API with sample requests
4. Verify all role-based dashboards load real data