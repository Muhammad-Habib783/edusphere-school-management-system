const express = require('express');
const sql = require('mssql/msnodesqlv8');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// ============================================
// SQL SERVER CONNECTION - Windows Authentication
// ============================================
const dbConfig = {
    server: 'DESKTOP-DTCE49H\\SQLEXPRESS',
    database: 'EduSphere',
    driver: 'msnodesqlv8',
    options: {
        trustedConnection: true,
        trustServerCertificate: true
    }
};

let pool;

async function connectDB() {
    try {
        pool = await sql.connect(dbConfig);
        console.log('✅ Connected to SQL Server - EduSphere Database');
        return pool;
    } catch (err) {
        console.error('❌ Database Connection Failed:', err.message);
        console.error('Please ensure SQL Server is running and you have access to EduSphere database');
    }
}
connectDB();

// ============================================
// API: TEST CONNECTION
// ============================================
app.get('/api/test', async (req, res) => {
    try {
        if (!pool) {
            return res.status(500).json({ success: false, message: 'Database not connected yet' });
        }
        const result = await pool.request().query('SELECT GETDATE() AS ServerTime, DB_NAME() AS DatabaseName');
        res.json({ 
            success: true, 
            message: 'Connected to SQL Server', 
            serverTime: result.recordset[0].ServerTime,
            database: result.recordset[0].DatabaseName
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: LOGIN
// ============================================
app.post('/api/login', async (req, res) => {
    const { username, password, role } = req.body;
    
    try {
        const roleResult = await pool.request()
            .input('roleName', sql.VarChar, role)
            .query('SELECT role_id FROM roles WHERE role_name = @roleName');
        
        if (roleResult.recordset.length === 0) {
            return res.json({ success: false, message: 'Invalid role selected' });
        }
        
        const role_id = roleResult.recordset[0].role_id;
        
        const userResult = await pool.request()
            .input('username', sql.VarChar, username)
            .input('password', sql.VarChar, password)
            .input('role_id', sql.Int, role_id)
            .query(`
                SELECT u.user_id, u.username, u.email, u.role_id, 
                       u.student_id, u.teacher_id, u.admin_id,
                       r.role_name
                FROM users u
                JOIN roles r ON u.role_id = r.role_id
                WHERE u.username = @username 
                AND u.password_hash = @password 
                AND u.role_id = @role_id
                AND u.is_active = 1
            `);
        
        if (userResult.recordset.length === 0) {
            return res.json({ success: false, message: 'Invalid username or password' });
        }
        
        const user = userResult.recordset[0];
        
        await pool.request()
            .input('user_id', sql.Int, user.user_id)
            .query('UPDATE users SET last_login = GETDATE() WHERE user_id = @user_id');
        
        let redirectUrl = '/';
        if (user.role_name === 'Admin') redirectUrl = '/admin-dashboard';
        else if (user.role_name === 'Teacher') redirectUrl = '/teacher-dashboard';
        else if (user.role_name === 'Student') redirectUrl = '/student-dashboard';
        
        res.json({
            success: true,
            message: 'Login successful',
            redirectUrl: redirectUrl,
            user: {
                userId: user.user_id,
                username: user.username,
                email: user.email,
                role: user.role_name,
                studentId: user.student_id,
                teacherId: user.teacher_id,
                adminId: user.admin_id
            }
        });
        
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: GET ALL STUDENTS
// ============================================
app.get('/api/students', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT s.student_id, s.roll_number, s.full_name, s.father_name, 
                   s.parent_phone, s.email, s.phone,
                   c.class_name, c.section
            FROM students s
            LEFT JOIN classes c ON s.class_id = c.class_id
            WHERE s.is_active = 1
        `);
        res.json({ success: true, students: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: GET STUDENTS WITH CLASS DETAILS (JOIN)
// ============================================
app.get('/api/students-with-class', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT s.student_id, s.roll_number, s.full_name, s.father_name,
                   s.parent_phone, s.email, s.phone,
                   c.class_name, c.section, c.academic_year
            FROM students s
            LEFT JOIN classes c ON s.class_id = c.class_id
            WHERE s.is_active = 1
        `);
        res.json({ success: true, students: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: GET TEACHERS WITH THEIR SUBJECTS (JOIN)
// ============================================
app.get('/api/teachers-with-subjects', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT t.teacher_id, t.teacher_code, t.full_name AS teacher_name,
                   t.qualification, t.specialization,
                   sub.subject_name, sub.subject_code
            FROM teachers t
            JOIN teacher_subject ts ON t.teacher_id = ts.teacher_id
            JOIN subjects sub ON ts.subject_id = sub.subject_id
            WHERE t.is_active = 1
        `);
        res.json({ success: true, teachers: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: GET CLASSES WITH SUBJECTS (MULTIPLE JOINS)
// ============================================
app.get('/api/classes-with-subjects', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT c.class_id, c.class_name, c.section,
                   sub.subject_name, sub.subject_code,
                   t.full_name AS teacher_name,
                   cs.is_compulsory
            FROM classes c
            JOIN class_subject cs ON c.class_id = cs.class_id
            JOIN subjects sub ON cs.subject_id = sub.subject_id
            LEFT JOIN teachers t ON c.class_teacher_id = t.teacher_id
            WHERE c.is_active = 1
        `);
        res.json({ success: true, classes: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: GET CLASS LIST
// ============================================
app.get('/api/classes', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT class_id, class_name, section, academic_year
            FROM classes
            WHERE is_active = 1
            ORDER BY class_name, section
        `);
        res.json({ success: true, classes: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/api/classes/:id', async (req, res) => {
    const classId = parseInt(req.params.id, 10);
    if (!classId) {
        return res.status(400).json({ success: false, message: 'Invalid class ID' });
    }
    try {
        const result = await pool.request()
            .input('class_id', sql.Int, classId)
            .query(`
                SELECT class_id, class_name, section, academic_year
                FROM classes
                WHERE class_id = @class_id
            `);
        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Class not found' });
        }
        res.json({ success: true, class: result.recordset[0] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: DASHBOARD SUMMARY
// ============================================
app.get('/api/dashboard-summary', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT 
                (SELECT COUNT(*) FROM students WHERE is_active = 1) AS students,
                (SELECT COUNT(*) FROM teachers WHERE is_active = 1) AS teachers,
                (SELECT COUNT(*) FROM classes WHERE is_active = 1) AS classes,
                (SELECT COUNT(*) FROM subjects) AS subjects,
                (SELECT COUNT(*) FROM teacher_subject) AS assignments,
                (SELECT COUNT(*) FROM exam_results) AS exams,
                (SELECT COUNT(*) FROM attendance) AS reports
        `);
        res.json({ success: true, ...result.recordset[0] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: ADD STUDENT (with User Account)
// ============================================
app.post('/api/students/add', async (req, res) => {
    const { roll_number, full_name, father_name, parent_name, parent_phone, phone, email, gender, address, class_id, username, password } = req.body;
    
    // Validate required fields
    if (!roll_number || !full_name || !username || !password) {
        return res.status(400).json({ success: false, message: 'Roll number, full name, username and password are required' });
    }
    
    try {
        // FIRST: Check if student with same roll number already exists
        const checkStudent = await pool.request()
            .input('roll_number', sql.VarChar, roll_number)
            .query(`SELECT student_id, roll_number FROM students WHERE roll_number = @roll_number AND is_active = 1`);
        
        if (checkStudent.recordset.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: `❌ Student with Roll Number "${roll_number}" already exists! Please use a unique roll number.` 
            });
        }
        
        // SECOND: Check if username already exists
        const checkUser = await pool.request()
            .input('username', sql.VarChar, username)
            .query(`SELECT user_id FROM users WHERE username = @username`);
        
        if (checkUser.recordset.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: `❌ Username "${username}" already exists! Please choose a different username.` 
            });
        }
        
        // Insert into students table
        const result = await pool.request()
            .input('roll_number', sql.VarChar, roll_number)
            .input('full_name', sql.VarChar, full_name)
            .input('father_name', sql.VarChar, father_name)
            .input('parent_name', sql.VarChar, parent_name)
            .input('parent_phone', sql.VarChar, parent_phone)
            .input('phone', sql.VarChar, phone)
            .input('email', sql.VarChar, email)
            .input('gender', sql.VarChar, gender)
            .input('address', sql.VarChar, address)
            .input('class_id', sql.Int, class_id || null)
            .input('admission_date', sql.Date, new Date())
            .query(`INSERT INTO students (roll_number, full_name, father_name, parent_name, parent_phone, phone, email, gender, address, class_id, admission_date, is_active) 
                    VALUES (@roll_number, @full_name, @father_name, @parent_name, @parent_phone, @phone, @email, @gender, @address, @class_id, @admission_date, 1);
                    SELECT SCOPE_IDENTITY() AS student_id;`);
        
        const studentId = result.recordset[0].student_id;
        
        // Insert into users table
        await pool.request()
            .input('username', sql.VarChar, username)
            .input('password', sql.VarChar, password)
            .input('email', sql.VarChar, email)
            .input('student_id', sql.Int, studentId)
            .query(`INSERT INTO users (username, password_hash, email, role_id, student_id, is_active) 
                    VALUES (@username, @password, @email, 9, @student_id, 1)`);
        
        res.json({ success: true, message: '✅ Student added successfully with login credentials' });
    } catch (err) {
        console.error('Add student error:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: SUBJECT LIST
// ============================================
app.get('/api/subjects', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT subject_id, subject_name, subject_code, credit_hours
            FROM subjects
            ORDER BY subject_name
        `);
        res.json({ success: true, subjects: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/api/subjects/:id', async (req, res) => {
    const subjectId = parseInt(req.params.id, 10);
    if (!subjectId) {
        return res.status(400).json({ success: false, message: 'Invalid subject ID' });
    }
    try {
        const result = await pool.request()
            .input('subject_id', sql.Int, subjectId)
            .query(`
                SELECT subject_id, subject_name, subject_code, credit_hours
                FROM subjects
                WHERE subject_id = @subject_id
            `);
        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Subject not found' });
        }
        res.json({ success: true, subject: result.recordset[0] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: TEACHER LIST
// ============================================
// NEW CODE (CORRECT)
app.get('/api/teachers', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT teacher_id, teacher_code, full_name, qualification, specialization, email, phone
            FROM teachers
            WHERE is_active = 1
            ORDER BY full_name
        `);
        res.json({ success: true, teachers: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/teachers', async (req, res) => {
    const { teacher_code, full_name, qualification, specialization, email, phone } = req.body;
    if (!teacher_code || !full_name) {
        return res.status(400).json({ success: false, message: 'Teacher code and name are required.' });
    }
    try {
        await pool.request()
            .input('teacher_code', sql.VarChar, teacher_code)
            .input('full_name', sql.VarChar, full_name)
            .input('qualification', sql.VarChar, qualification)
            .input('specialization', sql.VarChar, specialization)
            .input('email', sql.VarChar, email)
            .input('phone', sql.VarChar, phone)
            .query(`
                INSERT INTO teachers (
                    teacher_code,
                    full_name,
                    qualification,
                    specialization,
                    email,
                    phone,
                    is_active
                ) VALUES (
                    @teacher_code,
                    @full_name,
                    @qualification,
                    @specialization,
                    @email,
                    @phone,
                    1
                )
            `);
        res.json({ success: true, message: 'Teacher added successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: TEACHER ASSIGNMENTS
// ============================================
app.get('/api/teacher-assignments/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id, 10);
    if (!teacherId) {
        return res.status(400).json({ success: false, message: 'Invalid teacher ID' });
    }
    try {
        const result = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query(`
                SELECT DISTINCT
                    sub.subject_name,
                    sub.subject_code,
                    t.qualification,
                    t.specialization,
                    ISNULL(c.class_name, 'Not assigned') AS class_name,
                    ISNULL(c.section, '') AS section,
                    ISNULL(ct.academic_year, '') AS academic_year
                FROM teacher_subject ts
                JOIN subjects sub ON ts.subject_id = sub.subject_id
                JOIN teachers t ON ts.teacher_id = t.teacher_id
                LEFT JOIN class_teacher ct ON ts.teacher_id = ct.teacher_id AND ts.subject_id = ct.subject_id
                LEFT JOIN classes c ON ct.class_id = c.class_id
                WHERE ts.teacher_id = @teacher_id
                ORDER BY sub.subject_name
            `);
        res.json({ success: true, assignments: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: STUDENT PROFILE
// ============================================
app.get('/api/student-profile/:id', async (req, res) => {
    const studentId = parseInt(req.params.id, 10);
    if (!studentId) {
        return res.status(400).json({ success: false, message: 'Invalid student ID' });
    }
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT s.student_id,
                       s.roll_number,
                       s.full_name,
                       s.parent_name,
                       s.parent_phone,
                       s.email,
                       s.phone,
                       s.date_of_birth,
                       s.gender,
                       c.class_name,
                       c.section,
                       c.academic_year
                FROM students s
                LEFT JOIN classes c ON s.class_id = c.class_id
                WHERE s.student_id = @student_id
                AND s.is_active = 1
            `);
        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }
        res.json({ success: true, profile: result.recordset[0] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: STUDENT RESULT LIST
// ============================================
app.get('/api/student-results/:id', async (req, res) => {
    const studentId = parseInt(req.params.id, 10);
    if (!studentId) {
        return res.status(400).json({ success: false, message: 'Invalid student ID' });
    }
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT er.exam_name,
                       er.exam_date,
                       er.academic_year,
                       er.term,
                       sub.subject_name,
                       er.marks_obtained,
                       er.total_marks,
                       er.grade
                FROM exam_results er
                JOIN subjects sub ON er.subject_id = sub.subject_id
                WHERE er.student_id = @student_id
                ORDER BY er.exam_date DESC, er.academic_year DESC
            `);
        res.json({ success: true, results: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: STUDENT ATTENDANCE
// ============================================
app.get('/api/student-attendance/:id', async (req, res) => {
    const studentId = parseInt(req.params.id, 10);
    if (!studentId) {
        return res.status(400).json({ success: false, message: 'Invalid student ID' });
    }
    try {
        const attendancePromise = pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT a.date,
                       a.status,
                       c.class_name,
                       c.section
                FROM attendance a
                LEFT JOIN classes c ON a.class_id = c.class_id
                WHERE a.student_id = @student_id
                ORDER BY a.date DESC
            `);
        const summaryPromise = pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT
                    SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_count,
                    SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent_count,
                    SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late_count
                FROM attendance
                WHERE student_id = @student_id
            `);
        const [attendanceResult, summaryResult] = await Promise.all([attendancePromise, summaryPromise]);
        res.json({ success: true, attendance: attendanceResult.recordset, summary: summaryResult.recordset[0] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: STUDENT FEES
// ============================================
app.get('/api/student-fees/:id', async (req, res) => {
    const studentId = parseInt(req.params.id, 10);
    if (!studentId) {
        return res.status(400).json({ success: false, message: 'Invalid student ID' });
    }
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT fee_type,
                       amount,
                       paid_amount,
                       due_date,
                       paid_date,
                       status,
                       payment_method,
                       receipt_no
                FROM fees
                WHERE student_id = @student_id
                ORDER BY due_date DESC
            `);
        res.json({ success: true, fees: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: UPDATE STUDENT
// ============================================
app.put('/api/students/update/:id', async (req, res) => {
    const studentId = parseInt(req.params.id, 10);
    const { full_name, father_name, parent_name, parent_phone, phone, email, gender, address, class_id } = req.body;
    
    if (!studentId) {
        return res.status(400).json({ success: false, message: 'Invalid student ID' });
    }
    
    try {
        await pool.request()
            .input('student_id', sql.Int, studentId)
            .input('full_name', sql.VarChar, full_name)
            .input('father_name', sql.VarChar, father_name)
            .input('parent_name', sql.VarChar, parent_name)
            .input('parent_phone', sql.VarChar, parent_phone)
            .input('phone', sql.VarChar, phone)
            .input('email', sql.VarChar, email)
            .input('gender', sql.VarChar, gender)
            .input('address', sql.VarChar, address)
            .input('class_id', sql.Int, class_id || null)
            .query(`
                UPDATE students 
                SET full_name = @full_name,
                    father_name = @father_name,
                    parent_name = @parent_name,
                    parent_phone = @parent_phone,
                    phone = @phone,
                    email = @email,
                    gender = @gender,
                    address = @address,
                    class_id = @class_id
                WHERE student_id = @student_id
            `);
        res.json({ success: true, message: 'Student updated successfully' });
    } catch (err) {
        console.error('Update student error:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// SERVE HTML PAGES
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/index.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/login.html'));
});

app.get('/admin-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/admin-dashboard.html'));
});

app.get('/teacher-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/teacher-dashboard.html'));
});

app.get('/student-dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/student-dashboard.html'));
});


// Reset Password API
app.post('/api/reset-password', async (req, res) => {
    const { username, newPassword } = req.body;
    
    if (!username || !newPassword) {
        return res.json({ success: false, message: 'Username and password required' });
    }
    
    try {
        const userCheck = await pool.request()
            .input('username', sql.VarChar, username)
            .query('SELECT user_id FROM users WHERE username = @username');
        
        if (userCheck.recordset.length === 0) {
            return res.json({ success: false, message: 'Username not found' });
        }
        
        await pool.request()
            .input('username', sql.VarChar, username)
            .input('newPassword', sql.VarChar, newPassword)
            .query('UPDATE users SET password_hash = @newPassword WHERE username = @username');
        
        res.json({ success: true, message: 'Password reset successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ========== TEACHER APIs ==========

// Add Teacher
app.post('/api/teachers/add', async (req, res) => {
    const { teacher_code, full_name, qualification, specialization, email, phone, address, username, password } = req.body;
    
    // Validate required fields
    if (!teacher_code || !full_name || !username || !password) {
        return res.status(400).json({ success: false, message: 'Teacher code, full name, username and password are required' });
    }
    
    try {
        // FIRST: Check if teacher with same code already exists
        const checkTeacher = await pool.request()
            .input('teacher_code', sql.VarChar, teacher_code)
            .query(`SELECT teacher_id FROM teachers WHERE teacher_code = @teacher_code AND is_active = 1`);
        
        if (checkTeacher.recordset.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: `❌ Teacher with Code "${teacher_code}" already exists! Please use a unique teacher code.` 
            });
        }
        
        // SECOND: Check if username already exists
        const checkUser = await pool.request()
            .input('username', sql.VarChar, username)
            .query(`SELECT user_id FROM users WHERE username = @username`);
        
        if (checkUser.recordset.length > 0) {
            return res.status(400).json({ 
                success: false, 
                message: `❌ Username "${username}" already exists! Please choose a different username.` 
            });
        }
        
        // Insert into teachers table
        const result = await pool.request()
            .input('teacher_code', sql.VarChar, teacher_code)
            .input('full_name', sql.VarChar, full_name)
            .input('qualification', sql.VarChar, qualification)
            .input('specialization', sql.VarChar, specialization)
            .input('email', sql.VarChar, email)
            .input('phone', sql.VarChar, phone)
            .input('address', sql.VarChar, address)
            .input('hire_date', sql.Date, new Date())
            .query(`INSERT INTO teachers (teacher_code, full_name, qualification, specialization, email, phone, address, hire_date, is_active) 
                    VALUES (@teacher_code, @full_name, @qualification, @specialization, @email, @phone, @address, @hire_date, 1);
                    SELECT SCOPE_IDENTITY() AS teacher_id;`);
        
        const teacherId = result.recordset[0].teacher_id;
        
        // Insert into users table
        await pool.request()
            .input('username', sql.VarChar, username)
            .input('password', sql.VarChar, password)
            .input('email', sql.VarChar, email)
            .input('teacher_id', sql.Int, teacherId)
            .query(`INSERT INTO users (username, password_hash, email, role_id, teacher_id) 
                    VALUES (@username, @password, @email, 8, @teacher_id)`);
        
        res.json({ success: true, message: '✅ Teacher added successfully with login credentials' });
    } catch (err) { 
        console.error('Add teacher error:', err);
        res.status(500).json({ success: false, error: err.message }); 
    }
});


// Update Teacher
app.put('/api/teachers/update/:id', async (req, res) => {
    const { full_name, qualification, specialization, email, phone, address } = req.body;
    try {
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('full_name', sql.VarChar, full_name)
            .input('qualification', sql.VarChar, qualification)
            .input('specialization', sql.VarChar, specialization)
            .input('email', sql.VarChar, email)
            .input('phone', sql.VarChar, phone)
            .input('address', sql.VarChar, address)
            .query(`UPDATE teachers SET full_name=@full_name, qualification=@qualification, specialization=@specialization, email=@email, phone=@phone, address=@address WHERE teacher_id=@id`);
        res.json({ success: true, message: 'Teacher updated successfully' });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

app.get('/add-student', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/add-student.html'));
});

app.get('/add-teacher', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/add-teacher.html'));
});

app.get('/add-class', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/add-class.html'));
});

app.get('/add-subject', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/pages/add-subject.html'));
});

// Get single student for edit
app.get('/api/students/:id', async (req, res) => {
    try {
        const result = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`SELECT student_id, roll_number, full_name, father_name, parent_name, parent_phone, phone, email, class_id FROM students WHERE student_id = @id AND is_active = 1`);
        if (result.recordset.length === 0) return res.json({ success: false, message: 'Student not found' });
        res.json({ success: true, student: result.recordset[0] });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});

// Get single teacher for edit
app.get('/api/teachers/:id', async (req, res) => {
    try {
        const result = await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`SELECT teacher_id, teacher_code, full_name, qualification, specialization, email, phone FROM teachers WHERE teacher_id = @id AND is_active = 1`);
        if (result.recordset.length === 0) return res.json({ success: false, message: 'Teacher not found' });
        res.json({ success: true, teacher: result.recordset[0] });
    } catch (err) { res.status(500).json({ success: false, error: err.message }); }
});


// DELETE STUDENT - Permanently remove (Delete from users FIRST)
app.delete('/api/students/delete/:id', async (req, res) => {
    const studentId = parseInt(req.params.id);
    try {
        // First, get the user_id linked to this student
        const userResult = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query('SELECT user_id FROM users WHERE student_id = @student_id');
        
        // Delete from users table FIRST (to break foreign key constraint)
        if (userResult.recordset.length > 0) {
            const userId = userResult.recordset[0].user_id;
            await pool.request()
                .input('user_id', sql.Int, userId)
                .query('DELETE FROM users WHERE user_id = @user_id');
        }
        
        // Then delete from students table
        await pool.request()
            .input('id', sql.Int, studentId)
            .query('DELETE FROM students WHERE student_id = @id');
        
        res.json({ success: true, message: 'Student and user account deleted successfully' });
    } catch (err) {
        console.error('Delete error:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// DELETE TEACHER - Permanently remove (Delete from users FIRST)
app.delete('/api/teachers/delete/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    try {
        // First, get the user_id linked to this teacher
        const userResult = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query('SELECT user_id FROM users WHERE teacher_id = @teacher_id');
        
        // Delete from users table FIRST (to break foreign key constraint)
        if (userResult.recordset.length > 0) {
            const userId = userResult.recordset[0].user_id;
            await pool.request()
                .input('user_id', sql.Int, userId)
                .query('DELETE FROM users WHERE user_id = @user_id');
        }
        
        // Then delete from teachers table
        await pool.request()
            .input('id', sql.Int, teacherId)
            .query('DELETE FROM teachers WHERE teacher_id = @id');
        
        res.json({ success: true, message: 'Teacher and user account deleted successfully' });
    } catch (err) {
        console.error('Delete error:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: CLASSES MANAGEMENT
// ============================================

// Get all classes
app.get('/api/classes', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT class_id, class_name, section, academic_year 
            FROM classes WHERE is_active = 1
        `);
        res.json({ success: true, classes: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Add new class
app.post('/api/classes/add', async (req, res) => {
    const { class_name, section, academic_year } = req.body;
    try {
        await pool.request()
            .input('class_name', sql.VarChar, class_name)
            .input('section', sql.VarChar, section)
            .input('academic_year', sql.VarChar, academic_year)
            .query(`INSERT INTO classes (class_name, section, academic_year, is_active) 
                    VALUES (@class_name, @section, @academic_year, 1)`);
        res.json({ success: true, message: 'Class added successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Update class
app.put('/api/classes/update/:id', async (req, res) => {
    const { class_name, section, academic_year } = req.body;
    try {
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('class_name', sql.VarChar, class_name)
            .input('section', sql.VarChar, section)
            .input('academic_year', sql.VarChar, academic_year)
            .query(`UPDATE classes SET class_name=@class_name, section=@section, academic_year=@academic_year 
                    WHERE class_id=@id`);
        res.json({ success: true, message: 'Class updated successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Delete class
app.delete('/api/classes/delete/:id', async (req, res) => {
    try {
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`UPDATE classes SET is_active=0 WHERE class_id=@id`);
        res.json({ success: true, message: 'Class deleted successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: SUBJECTS MANAGEMENT
// ============================================

// Get all subjects
app.get('/api/subjects', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT subject_id, subject_name, subject_code, credit_hours 
            FROM subjects ORDER BY subject_name
        `);
        res.json({ success: true, subjects: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Add new subject
app.post('/api/subjects/add', async (req, res) => {
    const { subject_name, subject_code, credit_hours } = req.body;
    try {
        await pool.request()
            .input('subject_name', sql.VarChar, subject_name)
            .input('subject_code', sql.VarChar, subject_code)
            .input('credit_hours', sql.Int, credit_hours || 0)
            .query(`INSERT INTO subjects (subject_name, subject_code, credit_hours) 
                    VALUES (@subject_name, @subject_code, @credit_hours)`);
        res.json({ success: true, message: 'Subject added successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Update subject
app.put('/api/subjects/update/:id', async (req, res) => {
    const { subject_name, subject_code, credit_hours } = req.body;
    try {
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('subject_name', sql.VarChar, subject_name)
            .input('subject_code', sql.VarChar, subject_code)
            .input('credit_hours', sql.Int, credit_hours)
            .query(`UPDATE subjects SET subject_name=@subject_name, subject_code=@subject_code, credit_hours=@credit_hours 
                    WHERE subject_id=@id`);
        res.json({ success: true, message: 'Subject updated successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Delete subject
app.delete('/api/subjects/delete/:id', async (req, res) => {
    try {
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .query(`DELETE FROM subjects WHERE subject_id=@id`);
        res.json({ success: true, message: 'Subject deleted successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: ASSIGN SUBJECT TO CLASS
// ============================================

app.get('/api/class-subjects', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT 
                cs.class_id,
                cs.subject_id,
                c.class_name, 
                c.section, 
                s.subject_name, 
                s.subject_code,
                cs.is_compulsory
            FROM class_subject cs
            JOIN classes c ON cs.class_id = c.class_id
            JOIN subjects s ON cs.subject_id = s.subject_id
            WHERE c.is_active = 1
        `);
        
        // Add a virtual id for frontend
        const assignments = result.recordset.map((item, index) => ({
            id: index + 1,
            class_id: item.class_id,
            subject_id: item.subject_id,
            class_name: item.class_name,
            section: item.section,
            subject_name: item.subject_name,
            subject_code: item.subject_code,
            is_compulsory: item.is_compulsory
        }));
        
        res.json({ success: true, assignments: assignments });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Assign subject to class (with duplicate check)
app.post('/api/class-subjects/assign', async (req, res) => {
    const { class_id, subject_id, is_compulsory } = req.body;
    
    try {
        // Check if already exists
        const checkResult = await pool.request()
            .input('class_id', sql.Int, class_id)
            .input('subject_id', sql.Int, subject_id)
            .query(`SELECT * FROM class_subject WHERE class_id = @class_id AND subject_id = @subject_id`);
        
        if (checkResult.recordset.length > 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'This subject is already assigned to this class' 
            });
        }
        
        // Convert is_compulsory to proper BIT value
        const compulsoryValue = (is_compulsory === '1' || is_compulsory === 1) ? 1 : 0;
        
        // Insert new record
        await pool.request()
            .input('class_id', sql.Int, class_id)
            .input('subject_id', sql.Int, subject_id)
            .input('is_compulsory', sql.Bit, compulsoryValue)
            .query(`INSERT INTO class_subject (class_id, subject_id, is_compulsory) 
                    VALUES (@class_id, @subject_id, @is_compulsory)`);
        
        res.json({ success: true, message: 'Subject assigned to class successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Remove subject from class
app.delete('/api/class-subjects/remove', async (req, res) => {
    const { class_id, subject_id } = req.body;
    try {
        await pool.request()
            .input('class_id', sql.Int, class_id)
            .input('subject_id', sql.Int, subject_id)
            .query(`DELETE FROM class_subject WHERE class_id=@class_id AND subject_id=@subject_id`);
        res.json({ success: true, message: 'Subject removed from class' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: TEACHER SUBJECTS (Teacher Qualifications)
// ============================================

// Get all teacher subjects grouped by teacher
app.get('/api/teacher-subjects', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT t.teacher_id, t.full_name AS teacher_name, 
                   s.subject_id, s.subject_name
            FROM teacher_subject ts
            JOIN teachers t ON ts.teacher_id = t.teacher_id
            JOIN subjects s ON ts.subject_id = s.subject_id
            WHERE t.is_active = 1
            ORDER BY t.full_name, s.subject_name
        `);
        
        // Group by teacher
        const teacherMap = new Map();
        result.recordset.forEach(row => {
            if (!teacherMap.has(row.teacher_id)) {
                teacherMap.set(row.teacher_id, {
                    teacher_id: row.teacher_id,
                    teacher_name: row.teacher_name,
                    subjects: []
                });
            }
            teacherMap.get(row.teacher_id).subjects.push({
                subject_id: row.subject_id,
                subject_name: row.subject_name
            });
        });
        
        res.json({ success: true, teacherSubjects: Array.from(teacherMap.values()) });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Assign subject to teacher (with duplicate check)
app.post('/api/teacher-subjects/assign', async (req, res) => {
    const { teacher_id, subject_id } = req.body;
    
    try {
        // Check if already exists
        const checkResult = await pool.request()
            .input('teacher_id', sql.Int, teacher_id)
            .input('subject_id', sql.Int, subject_id)
            .query(`SELECT * FROM teacher_subject WHERE teacher_id = @teacher_id AND subject_id = @subject_id`);
        
        if (checkResult.recordset.length > 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'This teacher is already qualified to teach this subject' 
            });
        }
        
        // Insert new record
        await pool.request()
            .input('teacher_id', sql.Int, teacher_id)
            .input('subject_id', sql.Int, subject_id)
            .query(`INSERT INTO teacher_subject (teacher_id, subject_id) 
                    VALUES (@teacher_id, @subject_id)`);
        
        res.json({ success: true, message: 'Subject assigned to teacher' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Remove subject from teacher
app.delete('/api/teacher-subjects/remove', async (req, res) => {
    const { teacher_id, subject_id } = req.body;
    try {
        await pool.request()
            .input('teacher_id', sql.Int, teacher_id)
            .input('subject_id', sql.Int, subject_id)
            .query(`DELETE FROM teacher_subject WHERE teacher_id = @teacher_id AND subject_id = @subject_id`);
        res.json({ success: true, message: 'Subject removed from teacher' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// API: CLASS TEACHERS (Assign Teachers to Classes)
// ============================================

// Get all class teacher assignments
app.get('/api/class-teachers', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT 
                ROW_NUMBER() OVER (ORDER BY c.class_name) AS id,
                c.class_name, 
                c.section, 
                s.subject_name, 
                t.full_name AS teacher_name, 
                ct.academic_year,
                ct.class_id,
                ct.teacher_id,
                ct.subject_id
            FROM class_teacher ct
            JOIN classes c ON ct.class_id = c.class_id
            JOIN subjects s ON ct.subject_id = s.subject_id
            JOIN teachers t ON ct.teacher_id = t.teacher_id
            WHERE c.is_active = 1
            ORDER BY c.class_name, s.subject_name
        `);
        res.json({ success: true, assignments: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Assign teacher to class and subject (with duplicate check)
app.post('/api/class-teachers/assign', async (req, res) => {
    const { class_id, subject_id, teacher_id, academic_year } = req.body;
    
    try {
        // Check if already exists
        const checkResult = await pool.request()
            .input('class_id', sql.Int, class_id)
            .input('subject_id', sql.Int, subject_id)
            .input('teacher_id', sql.Int, teacher_id)
            .query(`SELECT * FROM class_teacher WHERE class_id = @class_id AND subject_id = @subject_id AND teacher_id = @teacher_id`);
        
        if (checkResult.recordset.length > 0) {
            return res.status(400).json({ 
                success: false, 
                error: 'This teacher is already assigned to this class and subject' 
            });
        }
        
        // Insert new record
        await pool.request()
            .input('class_id', sql.Int, class_id)
            .input('subject_id', sql.Int, subject_id)
            .input('teacher_id', sql.Int, teacher_id)
            .input('academic_year', sql.VarChar, academic_year)
            .query(`INSERT INTO class_teacher (class_id, subject_id, teacher_id, academic_year) 
                    VALUES (@class_id, @subject_id, @teacher_id, @academic_year)`);
        
        res.json({ success: true, message: 'Teacher assigned to class' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Remove class teacher assignment
app.delete('/api/class-teachers/remove', async (req, res) => {
    const { class_id, subject_id, teacher_id } = req.body;
    try {
        await pool.request()
            .input('class_id', sql.Int, class_id)
            .input('subject_id', sql.Int, subject_id)
            .input('teacher_id', sql.Int, teacher_id)
            .query(`DELETE FROM class_teacher WHERE class_id = @class_id AND subject_id = @subject_id AND teacher_id = @teacher_id`);
        res.json({ success: true, message: 'Assignment removed' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// STUDENT DASHBOARD API ENDPOINTS
// ============================================

// Get student profile data
app.get('/api/student/profile/:id', async (req, res) => {
    const studentId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT s.student_id, s.roll_number, s.full_name, s.father_name, 
                       s.parent_name, s.parent_phone, s.email, s.phone, s.admission_date,
                       c.class_name, c.section, c.academic_year
                FROM students s
                LEFT JOIN classes c ON s.class_id = c.class_id
                WHERE s.student_id = @student_id AND s.is_active = 1
            `);
        if (result.recordset.length === 0) {
            return res.json({ success: false, message: 'Student not found' });
        }
        res.json({ success: true, profile: result.recordset[0] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get student's subjects (based on their class)
app.get('/api/student/subjects/:id', async (req, res) => {
    const studentId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT s.subject_id, s.subject_name, s.subject_code, s.credit_hours,
                       cs.is_compulsory
                FROM students stu
                JOIN classes c ON stu.class_id = c.class_id
                JOIN class_subject cs ON c.class_id = cs.class_id
                JOIN subjects s ON cs.subject_id = s.subject_id
                WHERE stu.student_id = @student_id AND stu.is_active = 1
                ORDER BY s.subject_name
            `);
        res.json({ success: true, subjects: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get student's teachers (who teach their subjects)
app.get('/api/student/teachers/:id', async (req, res) => {
    const studentId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT DISTINCT t.teacher_id, t.full_name AS teacher_name, 
                       t.qualification, t.email, t.phone,
                       s.subject_name
                FROM students stu
                JOIN classes c ON stu.class_id = c.class_id
                JOIN class_teacher ct ON c.class_id = ct.class_id
                JOIN teachers t ON ct.teacher_id = t.teacher_id
                JOIN subjects s ON ct.subject_id = s.subject_id
                WHERE stu.student_id = @student_id AND stu.is_active = 1
                ORDER BY s.subject_name
            `);
        res.json({ success: true, teachers: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get student's results/exam marks
app.get('/api/student/results/:id', async (req, res) => {
    const studentId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT er.result_id, er.exam_name, er.exam_date, er.academic_year,
                       er.term, s.subject_name, er.marks_obtained, er.total_marks,
                       er.grade, er.remarks
                FROM exam_results er
                JOIN subjects s ON er.subject_id = s.subject_id
                WHERE er.student_id = @student_id
                ORDER BY er.exam_date DESC, er.academic_year DESC
            `);
        
        // Calculate overall percentage and grade
        let totalMarks = 0;
        let obtainedMarks = 0;
        result.recordset.forEach(r => {
            obtainedMarks += r.marks_obtained;
            totalMarks += r.total_marks;
        });
        const overallPercentage = totalMarks > 0 ? ((obtainedMarks / totalMarks) * 100).toFixed(2) : 0;
        
        res.json({ 
            success: true, 
            results: result.recordset,
            summary: {
                total_marks: totalMarks,
                obtained_marks: obtainedMarks,
                overall_percentage: overallPercentage
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get student's attendance
app.get('/api/student/attendance/:id', async (req, res) => {
    const studentId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT a.date, a.status, a.in_time, a.out_time,
                       c.class_name, c.section
                FROM attendance a
                JOIN classes c ON a.class_id = c.class_id
                WHERE a.student_id = @student_id
                ORDER BY a.date DESC
            `);
        
        // Calculate attendance summary
        let present = 0, absent = 0, late = 0;
        result.recordset.forEach(a => {
            if (a.status === 'Present') present++;
            else if (a.status === 'Absent') absent++;
            else if (a.status === 'Late') late++;
        });
        const total = present + absent + late;
        const attendancePercentage = total > 0 ? ((present / total) * 100).toFixed(2) : 0;
        
        res.json({ 
            success: true, 
            attendance: result.recordset,
            summary: {
                present: present,
                absent: absent,
                late: late,
                total: total,
                percentage: attendancePercentage
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get student's fee status
app.get('/api/student/fees/:id', async (req, res) => {
    const studentId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('student_id', sql.Int, studentId)
            .query(`
                SELECT fee_id, fee_type, amount, paid_amount, due_date, 
                       paid_date, status, payment_method, receipt_no
                FROM fees
                WHERE student_id = @student_id
                ORDER BY due_date DESC
            `);
        
        // Calculate fee summary
        let totalAmount = 0, totalPaid = 0;
        result.recordset.forEach(f => {
            totalAmount += f.amount;
            totalPaid += f.paid_amount || 0;
        });
        const pendingAmount = totalAmount - totalPaid;
        
        res.json({ 
            success: true, 
            fees: result.recordset,
            summary: {
                total_amount: totalAmount,
                paid_amount: totalPaid,
                pending_amount: pendingAmount
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// TEACHER DASHBOARD API ENDPOINTS
// ============================================

// Get teacher profile data
app.get('/api/teacher/profile/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query(`
                SELECT t.teacher_id, t.teacher_code, t.full_name, t.qualification, 
                       t.specialization, t.email, t.phone, t.address, t.hire_date, t.salary
                FROM teachers t
                WHERE t.teacher_id = @teacher_id AND t.is_active = 1
            `);
        if (result.recordset.length === 0) {
            return res.json({ success: false, message: 'Teacher not found' });
        }
        res.json({ success: true, profile: result.recordset[0] });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get classes taught by teacher
app.get('/api/teacher/classes/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query(`
                SELECT DISTINCT c.class_id, c.class_name, c.section, c.academic_year, c.room_number
                FROM class_teacher ct
                JOIN classes c ON ct.class_id = c.class_id
                WHERE ct.teacher_id = @teacher_id AND c.is_active = 1
                ORDER BY c.class_name, c.section
            `);
        res.json({ success: true, classes: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get subjects taught by teacher
app.get('/api/teacher/subjects/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query(`
                SELECT DISTINCT s.subject_id, s.subject_name, s.subject_code, s.credit_hours
                FROM teacher_subject ts
                JOIN subjects s ON ts.subject_id = s.subject_id
                WHERE ts.teacher_id = @teacher_id
                ORDER BY s.subject_name
            `);
        res.json({ success: true, subjects: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get students taught by teacher (with their class and subjects)
app.get('/api/teacher/students/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query(`
                SELECT DISTINCT s.student_id, s.roll_number, s.full_name, s.father_name, 
                       s.email, s.phone, c.class_name, c.section,
                       sub.subject_name
                FROM class_teacher ct
                JOIN classes c ON ct.class_id = c.class_id
                JOIN students s ON s.class_id = c.class_id
                JOIN subjects sub ON ct.subject_id = sub.subject_id
                WHERE ct.teacher_id = @teacher_id AND s.is_active = 1
                ORDER BY c.class_name, s.full_name
            `);
        res.json({ success: true, students: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get timetable/schedule for teacher
app.get('/api/teacher/timetable/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query(`
                SELECT ct.class_id, c.class_name, c.section, s.subject_name, 
                       s.subject_code, ct.academic_year, c.room_number
                FROM class_teacher ct
                JOIN classes c ON ct.class_id = c.class_id
                JOIN subjects s ON ct.subject_id = s.subject_id
                WHERE ct.teacher_id = @teacher_id AND c.is_active = 1
                ORDER BY c.class_name, s.subject_name
            `);
        res.json({ success: true, timetable: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get attendance records for teacher's students
app.get('/api/teacher/attendance/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    const { class_id, date } = req.query;
    try {
        let query = `
            SELECT a.attendance_id, a.student_id, s.full_name, s.roll_number, 
                   a.date, a.status, a.in_time, a.out_time, a.remarks,
                   c.class_name, c.section
            FROM attendance a
            JOIN students s ON a.student_id = s.student_id
            JOIN classes c ON a.class_id = c.class_id
            WHERE a.class_id IN (SELECT DISTINCT class_id FROM class_teacher WHERE teacher_id = @teacher_id)
        `;
        const request = pool.request().input('teacher_id', sql.Int, teacherId);
        
        if (class_id) {
            query += ` AND a.class_id = @class_id`;
            request.input('class_id', sql.Int, class_id);
        }
        if (date) {
            query += ` AND a.date = @date`;
            request.input('date', sql.Date, date);
        }
        
        query += ` ORDER BY a.date DESC, s.full_name`;
        
        const result = await request.query(query);
        res.json({ success: true, attendance: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Mark/Update attendance
app.post('/api/teacher/attendance/mark', async (req, res) => {
    const { student_id, class_id, date, status, in_time, out_time, remarks, marked_by } = req.body;
    try {
        // Check if attendance already exists
        const checkResult = await pool.request()
            .input('student_id', sql.Int, student_id)
            .input('class_id', sql.Int, class_id)
            .input('date', sql.Date, date)
            .query(`SELECT attendance_id FROM attendance WHERE student_id = @student_id AND class_id = @class_id AND date = @date`);
        
        if (checkResult.recordset.length > 0) {
            // Update existing
            await pool.request()
                .input('attendance_id', sql.Int, checkResult.recordset[0].attendance_id)
                .input('status', sql.VarChar, status)
                .input('in_time', sql.Time, in_time)
                .input('out_time', sql.Time, out_time)
                .input('remarks', sql.VarChar, remarks)
                .input('marked_by', sql.Int, marked_by)
                .query(`UPDATE attendance SET status=@status, in_time=@in_time, out_time=@out_time, remarks=@remarks, marked_by=@marked_by WHERE attendance_id=@attendance_id`);
        } else {
            // Insert new
            await pool.request()
                .input('student_id', sql.Int, student_id)
                .input('class_id', sql.Int, class_id)
                .input('date', sql.Date, date)
                .input('status', sql.VarChar, status)
                .input('in_time', sql.Time, in_time)
                .input('out_time', sql.Time, out_time)
                .input('remarks', sql.VarChar, remarks)
                .input('marked_by', sql.Int, marked_by)
                .query(`INSERT INTO attendance (student_id, class_id, date, status, in_time, out_time, remarks, marked_by) 
                        VALUES (@student_id, @class_id, @date, @status, @in_time, @out_time, @remarks, @marked_by)`);
        }
        res.json({ success: true, message: 'Attendance marked successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get teacher's salary history
app.get('/api/teacher/salary/:id', async (req, res) => {
    const teacherId = parseInt(req.params.id);
    try {
        const result = await pool.request()
            .input('teacher_id', sql.Int, teacherId)
            .query(`
                SELECT sp.salary_id, sp.amount, sp.payment_date, sp.month, sp.remarks
                FROM salary_payments sp
                WHERE sp.teacher_id = @teacher_id
                ORDER BY sp.payment_date DESC
            `);
        res.json({ success: true, salary_history: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// PROMOTE STUDENTS API ENDPOINTS
// ============================================

// Get students by class ID (for promotion)
app.get('/api/students/by-class/:class_id', async (req, res) => {
    const classId = parseInt(req.params.class_id);
    try {
        const result = await pool.request()
            .input('class_id', sql.Int, classId)
            .query(`
                SELECT s.student_id, s.roll_number, s.full_name, s.father_name, 
                       s.email, s.phone, c.class_name, c.section
                FROM students s
                JOIN classes c ON s.class_id = c.class_id
                WHERE s.class_id = @class_id AND s.is_active = 1
                ORDER BY s.full_name
            `);
        res.json({ success: true, students: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Promote students (single or multiple)
app.post('/api/students/promote', async (req, res) => {
    const { student_ids, from_class_id, to_class_id, academic_year, promoted_by, remarks } = req.body;
    
    if (!student_ids || student_ids.length === 0) {
        return res.status(400).json({ success: false, message: 'No students selected for promotion' });
    }
    
    try {
        // Ensure promotion_history table exists (create if missing)
        await pool.request().query(`
            IF NOT EXISTS (SELECT * FROM sys.objects WHERE object_id = OBJECT_ID(N'[dbo].[promotion_history]') AND type in (N'U'))
            BEGIN
                CREATE TABLE promotion_history (
                    promotion_id INT IDENTITY(1,1) PRIMARY KEY,
                    student_id INT NOT NULL,
                    promotion_date DATETIME DEFAULT GETDATE(),
                    from_class_id INT NULL,
                    to_class_id INT NULL,
                    academic_year VARCHAR(20) NULL,
                    promoted_by INT NULL,
                    remarks VARCHAR(255) NULL
                );
            END
        `);

        let promotedCount = 0;
        let failedCount = 0;
        const errors = [];
        for (const studentId of student_ids) {
            const transaction = new sql.Transaction(pool);
            try {
                // Start a transaction for each student
                await transaction.begin();

                // Use separate Request objects per query to avoid duplicate parameter names
                const reqCheck = new sql.Request(transaction);
                const checkResult = await reqCheck
                    .input('student_id', sql.Int, studentId)
                    .query(`SELECT student_id, class_id FROM students WHERE student_id = @student_id AND is_active = 1`);

                if (checkResult.recordset.length === 0) {
                    failedCount++;
                    errors.push(`Student ID ${studentId} not found or inactive`);
                    await transaction.rollback();
                    continue;
                }

                // Update student's class using a fresh request
                const reqUpdate = new sql.Request(transaction);
                await reqUpdate
                    .input('student_id', sql.Int, studentId)
                    .input('to_class_id', sql.Int, to_class_id)
                    .query(`UPDATE students SET class_id = @to_class_id WHERE student_id = @student_id`);

                // Insert promotion history using a fresh request
                const reqInsert = new sql.Request(transaction);
                await reqInsert
                    .input('student_id', sql.Int, studentId)
                    .input('from_class_id', sql.Int, from_class_id)
                    .input('to_class_id', sql.Int, to_class_id)
                    .input('academic_year', sql.VarChar, academic_year)
                    .input('promoted_by', sql.Int, promoted_by)
                    .input('remarks', sql.VarChar, remarks || null)
                    .query(`
                        INSERT INTO promotion_history 
                        (student_id, from_class_id, to_class_id, academic_year, promoted_by, remarks)
                        VALUES 
                        (@student_id, @from_class_id, @to_class_id, @academic_year, @promoted_by, @remarks)
                    `);

                await transaction.commit();
                promotedCount++;

            } catch (err) {
                // Ensure transaction rollback on error
                try { await transaction.rollback(); } catch (e) { /* ignore rollback errors */ }
                failedCount++;
                errors.push(`Student ID ${studentId}: ${err.message}`);
            }
        }
        
        res.json({
            success: true,
            message: `${promotedCount} students promoted successfully. ${failedCount} failed.`,
            promoted: promotedCount,
            failed: failedCount,
            errors: errors
        });
        
    } catch (err) {
        console.error('Promotion error:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// Get promotion history
app.get('/api/promotion-history', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT ph.promotion_id, ph.promotion_date, ph.academic_year, ph.remarks,
                   s.student_id, s.roll_number, s.full_name,
                   fc.class_name AS from_class, fc.section AS from_section,
                   tc.class_name AS to_class, tc.section AS to_section,
                   u.username AS promoted_by_name
            FROM promotion_history ph
            JOIN students s ON ph.student_id = s.student_id
            JOIN classes fc ON ph.from_class_id = fc.class_id
            JOIN classes tc ON ph.to_class_id = tc.class_id
            JOIN users u ON ph.promoted_by = u.user_id
            ORDER BY ph.promotion_date DESC
        `);
        res.json({ success: true, promotions: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Check if student is eligible for promotion (based on exam results)
app.get('/api/student/check-eligibility/:student_id/:class_id', async (req, res) => {
    const studentId = parseInt(req.params.student_id);
    const classId = parseInt(req.params.class_id);
    
    try {
        // Get subjects for this class
        const subjectsResult = await pool.request()
            .input('class_id', sql.Int, classId)
            .query(`
                SELECT s.subject_id, s.subject_name, s.passing_marks
                FROM class_subject cs
                JOIN subjects s ON cs.subject_id = s.subject_id
                WHERE cs.class_id = @class_id
            `);
        
        if (subjectsResult.recordset.length === 0) {
            return res.json({ 
                success: true, 
                eligible: true, 
                message: 'No subjects defined for this class. Student can be promoted.',
                details: []
            });
        }
        
        // Get student's results for these subjects
        let allPassed = true;
        const subjectResults = [];
        
        for (const subject of subjectsResult.recordset) {
            const result = await pool.request()
                .input('student_id', sql.Int, studentId)
                .input('subject_id', sql.Int, subject.subject_id)
                .query(`
                    SELECT TOP 1 marks_obtained, total_marks, grade
                    FROM exam_results
                    WHERE student_id = @student_id AND subject_id = @subject_id
                    ORDER BY exam_date DESC
                `);
            
          const passed = result.recordset.length > 0 && 
              (result.recordset[0].marks_obtained >= (subject.passing_marks || 40));
            
            if (!passed) allPassed = false;
            
            subjectResults.push({
                subject_name: subject.subject_name,
                marks_obtained: result.recordset[0]?.marks_obtained || null,
                total_marks: result.recordset[0]?.total_marks || null,
                passing_marks: subject.passing_marks || 33,
                passed: passed
            });
        }
        
        res.json({
            success: true,
            eligible: allPassed,
            message: allPassed ? 'Student is eligible for promotion' : 'Student has failed subjects and may not be eligible',
            details: subjectResults
        });
        
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// ADMIN: FEE MANAGEMENT ENDPOINTS
// ============================================

// Get all fees (admin)
app.get('/api/fees', async (req, res) => {
    try {
        const result = await pool.request().query(`
            SELECT f.fee_id, f.student_id, s.full_name, s.roll_number, f.fee_type, f.amount, f.paid_amount, f.due_date, f.paid_date, f.status, f.payment_method, f.receipt_no, f.remarks, f.collected_by
            FROM fees f
            LEFT JOIN students s ON f.student_id = s.student_id
            ORDER BY f.due_date DESC
        `);
        res.json({ success: true, fees: result.recordset });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Add fee for a student
app.post('/api/fees/add', async (req, res) => {
    const { student_id, fee_type, amount, due_date, payment_method, remarks } = req.body;
    if (!student_id || !fee_type || !amount || !due_date) return res.status(400).json({ success: false, message: 'student_id, fee_type, amount and due_date are required' });
    try {
        await pool.request()
            .input('student_id', sql.Int, student_id)
            .input('fee_type', sql.VarChar, fee_type)
            .input('amount', sql.Decimal(10,2), amount)
            .input('due_date', sql.Date, due_date)
            .input('payment_method', sql.VarChar, payment_method || null)
            .input('remarks', sql.VarChar, remarks || null)
            .query(`INSERT INTO fees (student_id, fee_type, amount, due_date, paid_amount, status, payment_method, remarks) VALUES (@student_id, @fee_type, @amount, @due_date, 0, 'Pending', @payment_method, @remarks)`);
        res.json({ success: true, message: 'Fee record created' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Mark fee as paid or update payment
app.put('/api/fees/pay/:id', async (req, res) => {
    const feeId = parseInt(req.params.id);
    const { paid_amount, payment_method, receipt_no, collected_by } = req.body;
    if (!feeId) return res.status(400).json({ success: false, message: 'Invalid fee id' });
    try {
        // Get fee amount
        const feeRes = await pool.request().input('fee_id', sql.Int, feeId).query('SELECT amount FROM fees WHERE fee_id = @fee_id');
        if (feeRes.recordset.length === 0) return res.status(404).json({ success: false, message: 'Fee record not found' });
        const amount = feeRes.recordset[0].amount;
        const newStatus = (paid_amount >= amount) ? 'Paid' : 'Partial';
        await pool.request()
            .input('fee_id', sql.Int, feeId)
            .input('paid_amount', sql.Decimal(10,2), paid_amount)
            .input('paid_date', sql.Date, new Date())
            .input('status', sql.VarChar, newStatus)
            .input('payment_method', sql.VarChar, payment_method || null)
            .input('receipt_no', sql.VarChar, receipt_no || null)
            .input('collected_by', sql.Int, collected_by || null)
            .query(`UPDATE fees SET paid_amount=@paid_amount, paid_date=GETDATE(), status=@status, payment_method=@payment_method, receipt_no=@receipt_no, collected_by=@collected_by WHERE fee_id=@fee_id`);
        res.json({ success: true, message: 'Fee payment updated' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Delete fee
app.delete('/api/fees/delete/:id', async (req, res) => {
    const feeId = parseInt(req.params.id);
    if (!feeId) return res.status(400).json({ success: false, message: 'Invalid fee id' });
    try {
        await pool.request().input('fee_id', sql.Int, feeId).query('DELETE FROM fees WHERE fee_id = @fee_id');
        res.json({ success: true, message: 'Fee deleted' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// START SERVER
// ============================================
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📁 Landing Page: http://localhost:${PORT}`);
    console.log(`🔐 Login Page: http://localhost:${PORT}/login`);
});