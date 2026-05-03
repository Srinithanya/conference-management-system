from flask import Flask, render_template, request, jsonify, session, redirect, url_for
import json
import os

app = Flask(__name__)
# Secret key is needed for session
app.secret_key = 'super_secret_key'
DATA_FILE = 'data.json'

def load_data():
    if not os.path.exists(DATA_FILE):
        return {"users": [], "papers": [], "reviews": [], "schedule": {}, "attendees": []}
    with open(DATA_FILE, 'r') as f:
        return json.load(f)

def save_data(data):
    with open(DATA_FILE, 'w') as f:
        json.dump(data, f, indent=4)

@app.route('/')
def home():
    if 'username' in session:
        return redirect(url_for('dashboard'))
    return redirect(url_for('login'))

@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'GET':
        return render_template('signup.html')
    data = request.json
    username = data.get('username')
    email = data.get('email')
    password = data.get('password')
    role = data.get('role')
    
    if not username or not email or not password or not role:
        return jsonify({'success': False, 'message': 'All fields are required'})
        
    db = load_data()
    for user in db['users']:
        if user['username'] == username:
            return jsonify({'success': False, 'message': 'Username already exists'})
            
    db['users'].append({'username': username, 'email': email, 'password': password, 'role': role})
    save_data(db)
    return jsonify({'success': True})

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'GET':
        return render_template('login.html')
    data = request.json
    username = data.get('username')
    password = data.get('password')
    db = load_data()
    for user in db['users']:
        if user['username'] == username and user['password'] == password:
            session['username'] = username
            session['role'] = user['role']
            return jsonify({'success': True, 'role': user['role']})
    return jsonify({'success': False, 'message': 'Invalid credentials'})

@app.route('/logout')
def logout():
    session.pop('username', None)
    session.pop('role', None)
    return redirect(url_for('login'))

@app.route('/dashboard')
def dashboard():
    if 'username' not in session:
        return redirect(url_for('login'))
    return render_template('dashboard.html', role=session['role'], username=session['username'])

@app.route('/api/dashboard-data')
def get_dashboard_data():
    if 'username' not in session:
        return jsonify({'error': 'Unauthorized'}), 401
    
    role = session['role']
    username = session['username']
    db = load_data()
    
    res = {}
    if role == 'Author':
        res['papers'] = [p for p in db['papers'] if p['author_username'] == username]
        res['schedule'] = db['schedule']
        res['is_attendee'] = username in db['attendees']
    elif role == 'Reviewer':
        res['assigned_papers'] = [p for p in db['papers'] if p.get('reviewer_username') == username]
        res['reviews'] = [r for r in db['reviews'] if r['paper_id'] in [p['id'] for p in res['assigned_papers']]]
    elif role == 'Organizer':
        res['papers'] = db['papers']
        res['reviews'] = db['reviews']
        res['schedule'] = db['schedule']
        res['attendees'] = db['attendees']
        res['reviewers'] = [u['username'] for u in db['users'] if u['role'] == 'Reviewer']
    elif role == 'Attendee':
        res['schedule'] = db['schedule']
        
    return jsonify(res)

@app.route('/submit-paper', methods=['POST'])
def submit_paper():
    if session.get('role') != 'Author': 
        return jsonify(success=False, message="Unauthorized")
    data = request.json
    db = load_data()
    if any(p['id'] == data['id'] for p in db['papers']):
        return jsonify(success=False, message="Paper ID already exists")
    db['papers'].append({
        'id': data['id'],
        'title': data['title'],
        'author_username': session['username'],
        'status': 'Pending',
        'reviewer_username': None
    })
    save_data(db)
    return jsonify(success=True)

@app.route('/assign-reviewer', methods=['POST'])
def assign_reviewer():
    if session.get('role') != 'Organizer': 
        return jsonify(success=False, message="Unauthorized")
    data = request.json
    paper_id = data['paper_id']
    reviewer = data['reviewer_username']
    db = load_data()
    for p in db['papers']:
        if p['id'] == paper_id:
            p['reviewer_username'] = reviewer
            break
    save_data(db)
    return jsonify(success=True)

@app.route('/submit-review', methods=['POST'])
def submit_review():
    if session.get('role') != 'Reviewer': 
        return jsonify(success=False, message="Unauthorized")
    data = request.json
    db = load_data()
    
    paper = next((p for p in db['papers'] if p['id'] == data['paper_id']), None)
    if not paper or paper.get('reviewer_username') != session['username']:
        return jsonify(success=False, message="Not assigned to this paper")
        
    db['reviews'].append({
        'paper_id': data['paper_id'],
        'score': int(data['score']),
        'comments': data['comments'],
        'reviewer_username': session['username']
    })
    save_data(db)
    return jsonify(success=True)

@app.route('/accept-paper', methods=['POST'])
def accept_paper():
    if session.get('role') != 'Organizer': 
        return jsonify(success=False, message="Unauthorized")
    data = request.json
    paper_id = data['paper_id']
    db = load_data()
    
    review = next((r for r in db['reviews'] if r['paper_id'] == paper_id), None)
    if review:
        if int(review['score']) > 7:
            status = 'Accepted'
        else:
            status = 'Rejected'
    else:
        return jsonify(success=False, message="No review found")
        
    author = "Unknown"
    for p in db['papers']:
        if p['id'] == paper_id:
            p['status'] = status
            author = p['author_username']
            break
            
    save_data(db)
    return jsonify(success=True, message=f"Notification Email Sent to User '{author}': Paper {paper_id} is {status}.")

@app.route('/register-attendee', methods=['POST'])
def register_attendee():
    if session.get('role') != 'Author': 
        return jsonify(success=False, message="Unauthorized")
    db = load_data()
    username = session['username']
    
    has_accepted = any(p['author_username'] == username and p['status'] == 'Accepted' for p in db['papers'])
    if not has_accepted:
        return jsonify(success=False, message="Must have an accepted paper to register")
        
    if username not in db['attendees']:
        db['attendees'].append(username)
        for u in db['users']:
            if u['username'] == username:
                u['role'] = 'Attendee'
                session['role'] = 'Attendee'
                break
        save_data(db)
    return jsonify(success=True)

@app.route('/schedule', methods=['POST'])
def schedule_conf():
    if session.get('role') != 'Organizer': 
        return jsonify(success=False, message="Unauthorized")
    data = request.json
    db = load_data()
    db['schedule'] = {
        'date': data['date'],
        'topic': data['topic']
    }
    save_data(db)
    return jsonify(success=True)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
