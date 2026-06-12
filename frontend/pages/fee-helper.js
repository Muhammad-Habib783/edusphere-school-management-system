// Fee management helper functions used by admin-dashboard.html
const API_BASE = 'http://localhost:3000';

async function loadFeeStudentsDropdown() {
    try {
        const res = await fetch(`${API_BASE}/api/students`);
        const data = await res.json();
        if (data.success) {
            const sel = document.getElementById('feeStudentId');
            sel.innerHTML = '<option value="">Select Student</option>' + data.students.map(s => `<option value="${s.student_id}">${s.full_name} (${s.roll_number})</option>`).join('');
        }
    } catch (e) { console.error('loadFeeStudentsDropdown error', e); }
}

async function loadFeesTable() {
    try {
        const res = await fetch(`${API_BASE}/api/fees`);
        const data = await res.json();
        if (data.success) {
            const tbody = document.getElementById('feesTableBody');
            tbody.innerHTML = data.fees.map(f => `
                <tr>
                    <td>${f.fee_id}</td>
                    <td>${f.full_name || '-'}</td>
                    <td>${f.roll_number || '-'}</td>
                    <td>${f.fee_type}</td>
                    <td>${f.amount}</td>
                    <td>${f.paid_amount || 0}</td>
                    <td>${f.due_date ? new Date(f.due_date).toLocaleDateString() : '-'}</td>
                    <td>${f.status}</td>
                    <td>${f.collected_by || '-'}</td>
                    <td>
                        <button class="btn-edit" onclick="openPayModal(${f.fee_id}, ${f.amount})">Pay</button>
                        <button class="btn-delete" onclick="deleteFee(${f.fee_id})">Delete</button>
                    </td>
                </tr>
            `).join('');
            if (data.fees.length === 0) tbody.innerHTML = '<tr><td colspan="10">No fee records</td></tr>';
        }
    } catch (e) { console.error('loadFeesTable error', e); }
}

async function addFee() {
    const student_id = parseInt(document.getElementById('feeStudentId').value);
    const fee_type = document.getElementById('feeType').value;
    const amount = parseFloat(document.getElementById('feeAmount').value);
    const due_date = document.getElementById('feeDueDate').value;
    const payment_method = document.getElementById('feePaymentMethod').value;
    const remarks = document.getElementById('feeRemarks').value;

    if (!student_id || !fee_type || !amount || !due_date) { alert('Please fill required fields'); return; }

    try {
        const res = await fetch(`${API_BASE}/api/fees/add`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id, fee_type, amount, due_date, payment_method, remarks })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message || 'Fee created');
            document.getElementById('feeType').value = '';
            document.getElementById('feeAmount').value = '';
            document.getElementById('feeDueDate').value = '';
            document.getElementById('feeRemarks').value = '';
            loadFeesTable();
        } else alert('Error: ' + (result.error || result.message || 'Failed'));
    } catch (e) { alert('Network error'); console.error(e); }
}

function openPayModal(feeId, amount) {
    const pay = prompt(`Enter paid amount for fee ${feeId} (total: ${amount})`);
    if (!pay) return;
    const paid_amount = parseFloat(pay);
    if (isNaN(paid_amount)) { alert('Invalid amount'); return; }
    payFee(feeId, paid_amount);
}

async function payFee(feeId, paid_amount) {
    try {
        const res = await fetch(`${API_BASE}/api/fees/pay/${feeId}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paid_amount, payment_method: 'Cash', receipt_no: null, collected_by: null })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message || 'Payment updated');
            loadFeesTable();
        } else alert('Error: ' + (result.error || result.message || 'Failed'));
    } catch (e) { alert('Network error'); console.error(e); }
}

async function deleteFee(feeId) {
    if (!confirm('Delete fee record?')) return;
    try {
        const res = await fetch(`${API_BASE}/api/fees/delete/${feeId}`, { method: 'DELETE' });
        const result = await res.json();
        if (result.success) { alert(result.message || 'Deleted'); loadFeesTable(); }
        else alert('Error: ' + (result.error || result.message || 'Failed'));
    } catch (e) { alert('Network error'); console.error(e); }
}

// Hook events
window.addEventListener('DOMContentLoaded', () => {
    const addFeeBtn = document.getElementById('addFeeBtn');
    if (addFeeBtn) addFeeBtn.onclick = addFee;
});