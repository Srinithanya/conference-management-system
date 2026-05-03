document.addEventListener('DOMContentLoaded', () => {

    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const u = document.getElementById('username').value;
            const p = document.getElementById('password').value;
            if(!u || !p) return;
            const res = await fetch('/login', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({username: u, password: p})
            });
            const data = await res.json();
            if(data.success) {
                window.location.href = '/dashboard';
            } else {
                document.getElementById('errorMsg').innerText = data.message;
            }
        });
    }

    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const u = document.getElementById('username').value;
            const em = document.getElementById('email').value;
            const p = document.getElementById('password').value;
            const r = document.getElementById('role').value;
            if(!u || !em || !p) return;
            const res = await fetch('/signup', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({username: u, email: em, password: p, role: r})
            });
            const data = await res.json();
            if(data.success) {
                // Once signed up, redirect to login page
                window.location.href = '/login';
            } else {
                document.getElementById('errorMsg').innerText = data.message;
            }
        });
    }

    const dashboardContainer = document.getElementById('dashboardContainer');
    if(dashboardContainer) {
        loadDashboard();
    }
});

function showModal(msg) {
    const modalMsg = document.getElementById('modalMessage');
    const modal = document.getElementById('notificationModal');
    if(modalMsg && modal) {
        modalMsg.innerText = msg;
        modal.style.display = 'block';
    } else {
        alert(msg);
    }
}
function closeModal() {
    const modal = document.getElementById('notificationModal');
    if(modal) {
        modal.style.display = 'none';
    }
}

async function loadDashboard() {
    const res = await fetch('/api/dashboard-data');
    const data = await res.json();
    const container = document.getElementById('dashboardContainer');
    container.innerHTML = '';
    
    if (typeof USER_ROLE === 'undefined') return;

    if (USER_ROLE === 'Author') {
        renderAuthorDashboard(container, data);
    } else if (USER_ROLE === 'Reviewer') {
        renderReviewerDashboard(container, data);
    } else if (USER_ROLE === 'Organizer') {
        renderOrganizerDashboard(container, data);
    } else if (USER_ROLE === 'Attendee') {
        renderAttendeeDashboard(container, data);
    }
}

function renderAuthorDashboard(container, data) {
    let html = `<div class="section">
        <h2>Submit a Paper</h2>
        <div class="form-group"><input type="text" id="paperId" placeholder="Paper ID (must be unique)"></div>
        <div class="form-group"><input type="text" id="paperTitle" placeholder="Paper Title"></div>
        <button onclick="submitPaper()">Submit Paper</button>
    </div>`;

    html += `<div class="section"><h2>Your Papers</h2>`;
    if(data.papers && data.papers.length > 0) {
        html += `<table><tr><th>ID</th><th>Title</th><th>Status</th></tr>`;
        let hasAccepted = false;
        data.papers.forEach(p => {
            html += `<tr><td>${p.id}</td><td>${p.title}</td><td>${p.status}</td></tr>`;
            if(p.status === 'Accepted') hasAccepted = true;
        });
        html += `</table>`;
        
        if(hasAccepted && !data.is_attendee) {
            html += `<button onclick="registerConference()" class="btn-action">Register for Conference</button>`;
        } else if (hasAccepted && data.is_attendee) {
            html += `<p style="color: green; font-weight: bold;">You are registered as an Attendee!</p>`;
        }
    } else {
        html += `<p>No papers submitted yet.</p>`;
    }
    html += `</div>`;
    
    container.innerHTML = html;
}

function renderReviewerDashboard(container, data) {
    let html = `<div class="section"><h2>Assigned Papers</h2>`;
    if(data.assigned_papers && data.assigned_papers.length > 0) {
        html += `<table><tr><th>ID</th><th>Title</th><th>Action</th></tr>`;
        data.assigned_papers.forEach(p => {
            let existingReview = data.reviews.find(r => r.paper_id === p.id);
            if(existingReview) {
                html += `<tr><td>${p.id}</td><td>${p.title}</td><td>Reviewed (Score: ${existingReview.score})</td></tr>`;
            } else {
                html += `<tr><td>${p.id}</td><td>${p.title}</td>
                <td>
                    <input type="number" id="score_${p.id}" placeholder="Score (1-10)" min="1" max="10" style="width:100px;display:inline;">
                    <input type="text" id="comment_${p.id}" placeholder="Comments" style="width:150px;display:inline;">
                    <button class="btn-action" onclick="submitReview('${p.id}')">Submit</button>
                </td></tr>`;
            }
        });
        html += `</table>`;
    } else {
        html += `<p>No papers assigned right now.</p>`;
    }
    html += `</div>`;
    container.innerHTML = html;
}

function renderOrganizerDashboard(container, data) {
    let html = `<div class="section"><h2>All Papers</h2>`;
    if(data.papers && data.papers.length > 0) {
        html += `<table><tr><th>ID</th><th>Title</th><th>Author</th><th>Reviewer</th><th>Status</th><th>Action</th></tr>`;
        data.papers.forEach(p => {
            let review = data.reviews.find(r => r.paper_id === p.id);
            let actionHtml = '';
            let reviewerDisplay = p.reviewer_username || 'None';
            let statusDisplay = p.status;
            
            if(!p.reviewer_username) {
                actionHtml = `<select id="assign_${p.id}">
                    <option value="">Select Reviewer</option>`;
                data.reviewers.forEach(r => {
                    actionHtml += `<option value="${r}">${r}</option>`;
                });
                actionHtml += `</select><button class="btn-action" onclick="assignReviewer('${p.id}')">Assign</button>`;
            } else if (review && p.status === 'Pending') {
                actionHtml = `Score: ${review.score} <button class="btn-action" onclick="acceptReject('${p.id}')">Decide</button>`;
            } else if (p.status !== 'Pending') {
                actionHtml = `Done`;
            } else {
                actionHtml = `Waiting for review`;
            }
            
            html += `<tr><td>${p.id}</td><td>${p.title}</td><td>${p.author_username}</td><td>${reviewerDisplay}</td><td>${statusDisplay}</td><td>${actionHtml}</td></tr>`;
        });
        html += `</table>`;
    } else {
        html += `<p>No papers submitted.</p>`;
    }
    html += `</div>`;

    html += `<div class="section"><h2>Conference Schedule</h2>`;
    html += `<div class="form-group"><input type="date" id="confDate" value="${data.schedule.date || ''}"></div>`;
    html += `<div class="form-group"><input type="text" id="confTopic" placeholder="Conference Topic" value="${data.schedule.topic || ''}"></div>`;
    html += `<button class="btn-action" onclick="saveSchedule()">Update Schedule</button>`;
    html += `</div>`;

    html += `<div class="section"><h2>Attendees List</h2><ul>`;
    if(data.attendees && data.attendees.length > 0) {
        data.attendees.forEach(a => {
            html += `<li>${a}</li>`;
        });
    } else {
        html += `<li>No attendees registered yet.</li>`;
    }
    html += `</ul></div>`;
    
    container.innerHTML = html;
}

function renderAttendeeDashboard(container, data) {
    let html = `<div class="section"><h2>Conference Schedule</h2>`;
    if(data.schedule && data.schedule.date) {
        html += `<p><strong>Date:</strong> ${data.schedule.date}</p>`;
        html += `<p><strong>Topic:</strong> ${data.schedule.topic}</p>`;
    } else {
        html += `<p>Schedule is not yet announced.</p>`;
    }
    html += `</div>`;
    container.innerHTML = html;
}

// API Calls
async function submitPaper() {
    let id = document.getElementById('paperId').value;
    let title = document.getElementById('paperTitle').value;
    if(!id || !title) { alert("Fill all fields"); return; }
    
    const res = await fetch('/submit-paper', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({id, title})
    });
    const result = await res.json();
    if(result.success) loadDashboard();
    else alert(result.message);
}

async function registerConference() {
    const res = await fetch('/register-attendee', { method: 'POST' });
    const result = await res.json();
    if(result.success) {
        showModal("Registered successfully context! You are now an Attendee.");
        setTimeout(() => window.location.reload(), 2000); 
    } else {
        alert(result.message);
    }
}

async function submitReview(paper_id) {
    let score = document.getElementById('score_'+paper_id).value;
    let comments = document.getElementById('comment_'+paper_id).value;
    if(!score || !comments) { alert("Fill all fields"); return; }
    
    const res = await fetch('/submit-review', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({paper_id, score, comments})
    });
    const result = await res.json();
    if(result.success) loadDashboard();
    else alert(result.message);
}

async function assignReviewer(paper_id) {
    let reviewer = document.getElementById('assign_'+paper_id).value;
    if(!reviewer) return;
    const res = await fetch('/assign-reviewer', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({paper_id, reviewer_username: reviewer})
    });
    const result = await res.json();
    if(result.success) loadDashboard();
    else alert(result.message);
}

async function acceptReject(paper_id) {
    const res = await fetch('/accept-paper', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({paper_id})
    });
    const result = await res.json();
    if(result.success) {
        showModal(result.message); // simulating email notification
        loadDashboard();
    } else {
        alert(result.message);
    }
}

async function saveSchedule() {
    let date = document.getElementById('confDate').value;
    let topic = document.getElementById('confTopic').value;
    if(!date || !topic) return;
    const res = await fetch('/schedule', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({date, topic})
    });
    const result = await res.json();
    if(result.success) {
        showModal("Schedule updated successfully.");
        loadDashboard();
    } else {
        alert(result.message);
    }
}
