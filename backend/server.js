const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');

// =========================================================
// 1. Data Structure: Min Heap Implementation for Priority Queue
// =========================================================
class BookingNode {
    constructor(time, machineId, userName) {
        // 'time' (timestamp) is the priority key (Earliest Booking Time First)
        this.time = time; 
        this.machineId = machineId;
        this.userName = userName;
        this.id = Date.now() + Math.random();
    }
}

class MinHeap {
    constructor() {
        this.heap = [];
    }

    getParentIndex(i) { return Math.floor((i - 1) / 2); }
    getLeftChildIndex(i) { return 2 * i + 1; }
    getRightChildIndex(i) { return 2 * i + 2; }
    swap(i, j) { [this.heap[i], this.heap[j]] = [this.heap[j], this.heap[i]]; }
    
    isEmpty() { return this.heap.length === 0; }
    
    peek() {
        if (this.isEmpty()) return null;
        return this.heap[0];
    }

    enqueue(booking) {
        this.heap.push(booking);
        this.bubbleUp();
    }

    dequeue() {
        if (this.isEmpty()) return null;
        if (this.heap.length === 1) return this.heap.pop();
        
        const min = this.heap[0];
        this.heap[0] = this.heap.pop();
        this.sinkDown();
        return min;
    }

    bubbleUp() {
        let index = this.heap.length - 1;
        while (index > 0) {
            let parentIndex = this.getParentIndex(index);
            if (this.heap[index].time < this.heap[parentIndex].time) {
                this.swap(index, parentIndex);
                index = parentIndex;
            } else {
                break;
            }
        }
    }

    sinkDown() {
        let index = 0;
        const length = this.heap.length;
        
        while (true) {
            let leftChildIndex = this.getLeftChildIndex(index);
            let rightChildIndex = this.getRightChildIndex(index);
            let smallest = index;

            if (leftChildIndex < length && 
                this.heap[leftChildIndex].time < this.heap[smallest].time) {
                smallest = leftChildIndex;
            }

            if (rightChildIndex < length && 
                this.heap[rightChildIndex].time < this.heap[smallest].time) {
                smallest = rightChildIndex;
            }

            if (smallest !== index) {
                this.swap(index, smallest);
                index = smallest;
            } else {
                break;
            }
        }
    }

    getQueue() {
        return [...this.heap].sort((a, b) => a.time - b.time); 
    }
}


// =========================================================
// 2. Express Server Setup and Application Logic
// =========================================================
const app = express();
const PORT = 3000;

// *** Configuration Times (for fast testing) ***
const DURATION_MS = 10 * 60 * 1000;           // 10 minutes usage time
const AUTO_PROCESS_DELAY_MS = 5 * 60 * 1000;  // 5 minutes grace period before skipping

app.use(cors()); 
app.use(bodyParser.json());

const bookingQueue = new MinHeap();
const activeJobs = []; 

// Helper: Filters out completed jobs (Automatic queue completion)
function getActiveJobs() {
    const now = Date.now();
    const active = activeJobs.filter(job => job.endTime > now);
    
    const completedJobs = activeJobs.filter(job => job.endTime <= now);
    completedJobs.forEach(job => {
        console.log(`[COMPLETED] Job finished: ${job.userName} on ${job.machineId}`);
    });
    
    activeJobs.length = 0; 
    activeJobs.push(...active);
    
    return active.sort((a, b) => a.machineId.localeCompare(b.machineId));
}

// =========================================================
// 3. Auto Process Logic (Skipping and Auto-Start)
// =========================================================
function autoProcessQueue() {
    // We only need to check the active jobs once here to clean up the list
    // before checking for available machines.
    getActiveJobs(); 
    
    while (!bookingQueue.isEmpty()) {
        const nextJob = bookingQueue.peek(); 
        const now = Date.now();
        const overdueTime = nextJob.time + AUTO_PROCESS_DELAY_MS;
        
        const currentlyUsedMachines = activeJobs.map(job => job.machineId);

        // 1. Tactic: Skipped (Overdue Check)
        if (now > overdueTime) {
            // Queue is overdue (> 5 minutes past booking time) and is skipped.
            const skippedJob = bookingQueue.dequeue();
            console.log(`[SKIPPED] Job skipped: ${skippedJob.userName} on ${skippedJob.machineId}`);
            continue; // Check the next queue immediately
        } 
        
        // 2. Tactic: Auto-Start (Available Machine Check)
        if (now >= nextJob.time) {
            
            // Condition: Machine must be FREE
            if (!currentlyUsedMachines.includes(nextJob.machineId)) {
                
                // Machine is free, and it's time (or passed the time, but within 5 mins grace period)
                const jobToProcess = bookingQueue.dequeue();
                
                const startTime = Date.now(); 
                const endTime = startTime + DURATION_MS;
                
                const runningJob = {
                    ...jobToProcess,
                    startTime,
                    endTime,
                    duration: DURATION_MS
                };

                activeJobs.push(runningJob);
                
                console.log(`[AUTO] Job started: ${runningJob.userName} for ${runningJob.machineId}`);
                continue; // Check the next queue immediately (in case another machine is free)
                
            } else {
                 // Machine is busy. Cannot start, must break.
                 break; 
            }
        }
        
        // Queue is not yet due (nextJob.time > now), or the machine is busy. Break the loop.
        break;
    }
}

// Run auto-processing logic every 5 seconds
setInterval(autoProcessQueue, 5000); 

// --- API 1: New Booking ---
app.post('/api/book', (req, res) => {
    const { time, machineId, userName } = req.body;
    
    if (!time || !machineId || !userName) {
        return res.status(400).send({ message: 'Missing booking details' });
    }
    
    const newBooking = new BookingNode(time, machineId, userName);
    bookingQueue.enqueue(newBooking);
    
    res.status(201).send({ message: 'Booking successful', booking: newBooking });
});

// --- API 2: Get Current Queue (Waiting List) ---
app.get('/api/queue', (req, res) => {
    res.json({ queue: bookingQueue.getQueue() }); 
});

// --- API 3: Get Active Jobs (Currently Running) ---
app.get('/api/active', (req, res) => {
    res.json({ activeJobs: getActiveJobs() });
});

// --- API 4: Process Next Job (Manual Admin Action: Strict Check) ---
app.post('/api/process', (req, res) => {
    const nextJob = bookingQueue.peek();

    if (!nextJob) {
        return res.status(404).json({ message: 'คิวว่างเปล่า ไม่มีงานให้เริ่ม' });
    }
    
    // Check machine availability strictly
    const currentlyUsedMachines = getActiveJobs().map(job => job.machineId);
    if (currentlyUsedMachines.includes(nextJob.machineId)) {
        // Block manual start if machine is busy (No Queue Insertion)
        return res.status(409).json({ message: `❌ เครื่อง ${nextJob.machineId} กำลังถูกใช้งานโดยคิวอื่นอยู่` });
    }

    // Dequeue and start job (Machine is free)
    const jobToProcess = bookingQueue.dequeue();
    
    if (jobToProcess) {
        const startTime = Date.now();
        const endTime = startTime + DURATION_MS;
        
        const runningJob = {
            ...jobToProcess,
            startTime,
            endTime,
            duration: DURATION_MS
        };

        activeJobs.push(runningJob);
        
        res.json({ 
            message: `[MANUAL] เริ่มใช้งานเครื่อง ${jobToProcess.machineId} โดย ${jobToProcess.userName}. เสร็จใน 10 นาที.`, 
            job: runningJob 
        });
    } else {
         res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงคิว' });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Backend server running at http://localhost:${PORT}`);
    console.log(`*** DURATION: 10 MINUTES ***`);
    console.log(`*** OVERDUE TIME: 5 MINUTES (คิวถูกข้ามทันที) ***`);
});