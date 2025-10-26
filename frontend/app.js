const API_URL = 'http://localhost:3000/api';

// --- Function to fetch and display the current waiting queue ---
async function fetchQueue() {
    const queueListElement = document.getElementById('current-queue');
    queueListElement.innerHTML = '<li>กำลังโหลด...</li>';
    try {
        const response = await fetch(`${API_URL}/queue`);
        const data = await response.json();
        
        queueListElement.innerHTML = '';
        if (data.queue.length === 0) {
            queueListElement.innerHTML = '<li>ไม่มีคิวที่กำลังรอ</li>';
        } else {
            data.queue.forEach((booking, index) => {
                const li = document.createElement('li');
                const bookedTime = new Date(booking.time).toLocaleString('th-TH', {
                    year: 'numeric', month: 'short', day: 'numeric', 
                    hour: '2-digit', minute: '2-digit'
                });
                
                li.innerHTML = `
                    **คิว #${index + 1}:** ${booking.userName} <br>
                    เครื่อง: **${booking.machineId}** | เวลาเริ่มจอง: **${bookedTime}**
                `;
                queueListElement.appendChild(li);
            });
        }
    } catch (error) {
        console.error('Error fetching queue:', error);
        queueListElement.innerHTML = '<li>⚠️ ไม่สามารถเชื่อมต่อ Backend ได้ (ตรวจสอบว่า Node.js Server รันอยู่หรือไม่)</li>';
    }
}

// --- Function to handle new booking submission ---
async function submitBooking() {
    const userName = document.getElementById('user').value.trim();
    const machineId = document.getElementById('machine').value;
    const datetimeLocal = document.getElementById('datetime').value; 
    const statusMessage = document.getElementById('booking-status');

    statusMessage.textContent = ''; 
    statusMessage.style.backgroundColor = '';

    if (!userName || !machineId || !datetimeLocal) {
        statusMessage.textContent = '❌ กรุณากรอกข้อมูลให้ครบ';
        statusMessage.style.backgroundColor = 'red';
        return;
    }

    const time = new Date(datetimeLocal).getTime(); 
    
    if (time <= Date.now() - (60000 * 5)) {
        statusMessage.textContent = '❌ กรุณาเลือกเวลาในอนาคต';
        statusMessage.style.backgroundColor = 'red';
        return;
    }

    try {
        const response = await fetch(`${API_URL}/book`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userName, machineId, time })
        });

        const result = await response.json();
        if (response.ok) {
            statusMessage.textContent = `✅ จองสำเร็จ! คิวของคุณถูกจัดเรียงแล้ว`;
            statusMessage.style.backgroundColor = 'green';
            fetchQueue();
        } else {
            statusMessage.textContent = `❌ จองไม่สำเร็จ: ${result.message}`;
            statusMessage.style.backgroundColor = 'red';
        }
    } catch (error) {
        console.error('Error submitting booking:', error);
        statusMessage.textContent = '❌ เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิร์ฟเวอร์';
        statusMessage.style.backgroundColor = 'red';
    }
}


// --- Function to fetch and display currently active jobs ---
async function fetchActiveJobs() {
    const activeListElement = document.getElementById('current-active-jobs');
    const statusMessage = document.getElementById('active-status-message');
    
    try {
        const response = await fetch(`${API_URL}/active`);
        const data = await response.json();
        
        activeListElement.innerHTML = '';
        statusMessage.textContent = `อัปเดตล่าสุด: ${new Date().toLocaleTimeString('th-TH')}`;

        if (data.activeJobs.length === 0) {
            activeListElement.innerHTML = '<li>✅ ไม่มีเครื่องที่กำลังใช้งานอยู่</li>';
        } else {
            data.activeJobs.forEach((job) => {
                const li = document.createElement('li');
                const endTime = new Date(job.endTime);
                const remainingMs = job.endTime - Date.now();
                
                const remainingMinutes = Math.floor(remainingMs / 60000);
                const remainingSeconds = Math.floor((remainingMs % 60000) / 1000);
                
                li.style.borderLeftColor = '#ffc107'; 
                
                li.innerHTML = `
                    เครื่อง: **${job.machineId}** | ผู้ใช้งาน: **${job.userName}**<br>
                    ⏳ **เหลือเวลา: ${remainingMinutes} นาที ${remainingSeconds} วินาที** (คาดว่าเสร็จสิ้น: ${endTime.toLocaleTimeString('th-TH')})
                `;
                activeListElement.appendChild(li);
            });
        }
    } catch (error) {
        console.error('Error fetching active jobs:', error);
        activeListElement.innerHTML = '<li>⚠️ ไม่สามารถเชื่อมต่อ Backend ได้</li>';
    }
}

// --- MODIFIED Function to process next job (Manual Start) ---
async function processNextJob() {
    if (!confirm("คุณยืนยันที่จะเริ่มใช้งานเครื่องซักผ้าสำหรับคิวที่เร็วที่สุดหรือไม่? (จะใช้เวลา 10 นาที)")) return;
    
    try {
        const response = await fetch(`${API_URL}/process`, {
            method: 'POST'
        });
        
        const result = await response.json();
        
        if (response.status === 409) {
            alert(result.message); // แจ้งเตือนถ้าเครื่องไม่ว่าง
        } else if (response.ok) {
            alert(result.message); // แจ้งเตือนถ้าเริ่มสำเร็จ
            fetchQueue(); 
            fetchActiveJobs(); 
        } else {
             alert(`❌ ข้อผิดพลาด: ${result.message}`);
        }
    } catch (error) {
        console.error('Error processing job:', error);
        alert('❌ เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิร์ฟเวอร์');
    }
}

// --- INITIAL LOAD and AUTO-REFRESH ---
document.addEventListener('DOMContentLoaded', () => {
    // Set up Auto-refresh every 5 seconds
    setInterval(() => {
        fetchQueue();
        fetchActiveJobs();
    }, 5000); 
});