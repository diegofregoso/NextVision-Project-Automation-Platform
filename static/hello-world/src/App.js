import React, { useState } from 'react';
import PhasesManager from './PhasesManager'; 
import ProjectCreator from './ProjectCreator';
import NotificationManager from './NotificationManager';
import BudgetManager from './BudgetManager';
import './App.css'; 

function App() {
    const [activeTab, setActiveTab] = useState('phases'); 

    return (
        <div className="app-container">
            <h2>NextVision Project Automation Platform</h2>

            
            <div className="tab-nav">
                <button 
                    className={`tab-button ${activeTab === 'phases' ? 'active' : ''}`}
                    onClick={() => setActiveTab('phases')}
                >
                    Phase management
                </button>
                <button 
                    className={`tab-button ${activeTab === 'creator' ? 'active' : ''}`}
                    onClick={() => setActiveTab('creator')}
                >
                    Create new project
                </button>
                <button 
                    className={`tab-button ${activeTab === 'notifications' ? 'active' : ''}`}
                    onClick={() => setActiveTab('notifications')}
                >
                    Project notifications 
                </button>
                <button 
                    className={`tab-button ${activeTab === 'budget' ? 'active' : ''}`}
                    onClick={() => setActiveTab('budget')}
                >
                    Budget management
                </button>
            </div>

            
            <div>
                {activeTab === 'phases' && <PhasesManager />}
                {activeTab === 'creator' && <ProjectCreator />}
                {activeTab === 'notifications' && <NotificationManager />}
                {activeTab === 'budget' && <BudgetManager />}
                
            </div>
        </div>
    );
}
export default App;