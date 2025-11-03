import React, { useState, useEffect } from 'react';
import { invoke, router } from '@forge/bridge'; 

const NotificationManager = () => {
    const [dueDateIssues, setDueDateIssues] = useState([]);
    const [issuesByProject, setIssuesByProject] = useState({});
    const [budgetAlerts, setBudgetAlerts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [activeTab, setActiveTab] = useState('dueDates');

    const loadDueDates = async () => {
        setLoading(true);
        try {
            const result = await invoke('checkDueDates-function');
            if (result.success) {
                setDueDateIssues(result.issues || []);
                setIssuesByProject(result.issuesByProject || {});
                setMessage(result.message || 'Due dates checked successfully');
            } else {
                setMessage(result.error || 'Error checking due dates');
            }
        } catch (error) {
            setMessage('Error checking due dates');
        }
        setLoading(false);
    };

    const loadBudgetAlerts = async () => {
        setLoading(true);
        try {
            const result = await invoke('checkBudgetAlerts-function');
            if (result.success) {
                setBudgetAlerts(result.alerts || []);
                setMessage(result.message || 'Budget alerts checked successfully');
            } else {
                setMessage(result.error || 'Error checking budget alerts');
            }
        } catch (error) {
            setMessage('Error checking budget alerts');
        }
        setLoading(false);
    };

    const getPriorityClass = (priority) => {
        switch (priority) {
            case 'high': return 'priority-high';
            case 'medium': return 'priority-medium';
            case 'low': return 'priority-low';
            default: return 'priority-low';
        }
    };

    const getPriorityText = (priority) => {
        switch (priority) {
            case 'high': return 'High priority';
            case 'medium': return 'Medium priority';
            case 'low': return 'Low priority';
            default: return 'Low priority';
        }
    };

    const openIssueInJira = async (issueKey) => {
        try {
            const result = await invoke('getBaseUrlFunction');
            if (result.success) {
                const issueUrl = `${result.baseUrl}/browse/${issueKey}`;
                router.open(issueUrl);
            }
        } catch (error) {
            console.error('Error opening issue:', error);
        }
    };

    const openProjectInJira = async (projectKey) => {
        try {
            const result = await invoke('getBaseUrlFunction');
            if (result.success) {
                const projectUrl = `${result.baseUrl}/jira/software/c/projects/${projectKey}/summary`;
                router.open(projectUrl);
            }
        } catch (error) {
            console.error('Error opening project:', error);
        }
    };

    useEffect(() => {
        loadDueDates();
        loadBudgetAlerts();
    }, []);

    return (
        <div className="notification-manager">
            <h3>Project notifications</h3>
            <p>Monitor due dates and budget alerts across all projects</p>
            
            {message && (
                <div className={`message ${message.includes('Error') ? 'error' : 'success'}`}>
                    {message}
                </div>
            )}

            <div className="notification-tabs">
                <button 
                    className={`tab-button ${activeTab === 'dueDates' ? 'active' : ''}`}
                    onClick={() => setActiveTab('dueDates')}
                >
                    Due dates ({dueDateIssues.length})
                </button>
                <button 
                    className={`tab-button ${activeTab === 'budget' ? 'active' : ''}`}
                    onClick={() => setActiveTab('budget')}
                >
                    Budget alerts ({budgetAlerts.length})
                </button>
            </div>

            <div className="manual-check-section">
                <button 
                    onClick={loadDueDates}
                    disabled={loading}
                    className="btn-primary"
                >
                    Refresh due dates
                </button>
                <button 
                    onClick={loadBudgetAlerts}
                    disabled={loading}
                    className="btn-primary"
                >
                    Refresh budget alerts
                </button>
            </div>

            {activeTab === 'dueDates' && (
                <div className="due-dates-section">
                    <h4>Tasks due in next 7 days</h4>
                    
                    {loading ? (
                        <p>Loading due dates...</p>
                    ) : dueDateIssues.length === 0 ? (
                        <p>No tasks due in the next 7 days</p>
                    ) : (
                        <div className="projects-container">
                            {Object.values(issuesByProject).map(project => (
                                <div key={project.key} className="project-group">
                                    <div className="project-header">
                                        <h5 className="project-title">
                                            {project.name} ({project.key})
                                        </h5>
                                        <button 
                                            onClick={() => openProjectInJira(project.key)}
                                            className="btn-link btn-small"
                                            title="Open project in Jira"
                                        >
                                            Open project
                                        </button>
                                    </div>
                                    <div className="issues-list">
                                        {project.issues.map(issue => (
                                            <div key={issue.key} className={`issue-item ${getPriorityClass(issue.priority)}`}>
                                                <div className="issue-header">
                                                    <span 
                                                        className="issue-key link"
                                                        onClick={() => openIssueInJira(issue.key)}
                                                        title="Open in Jira"
                                                    >
                                                        {issue.key}
                                                    </span>
                                                    <span className={`priority-badge ${getPriorityClass(issue.priority)}`}>
                                                        {getPriorityText(issue.priority)}
                                                    </span>
                                                </div>
                                                <div className="issue-summary">{issue.summary}</div>
                                                <div className="issue-details">
                                                    <span>Type: {issue.issueType}</span>
                                                    <span>Due: {new Date(issue.dueDate).toLocaleDateString()} ({issue.daysUntilDue} days)</span>
                                                    <span>Assignee: {issue.assignee}</span>
                                                    <span>Status: {issue.status}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {activeTab === 'budget' && (
                <div className="budget-alerts-section">
                    <h4>Budget alerts</h4>
                    
                    {loading ? (
                        <p>Loading budget alerts...</p>
                    ) : budgetAlerts.length === 0 ? (
                        <p>No budget alerts at this time</p>
                    ) : (
                        <div className="alerts-list">
                            {budgetAlerts.map((alert, index) => (
                                <div key={index} className={`alert-item alert-level-${alert.level}`}>
                                    <div className="alert-header">
                                        <span 
                                            className="project-key link"
                                            onClick={() => openProjectInJira(alert.projectKey)}
                                            title="Open project in Jira"
                                        >
                                            {alert.projectKey}
                                        </span>
                                        <span className="alert-level">Alert: {alert.level}%</span>
                                        {alert.isNew && <span className="new-alert">NEW</span>}
                                    </div>
                                    <div className="alert-details">
                                        <div>Budget: ${alert.initialBudget.toLocaleString()}</div>
                                        <div>Used: ${alert.currentTotal.toLocaleString()} ({alert.percentage.toFixed(1)}%)</div>
                                        <div>Remaining: ${alert.remaining.toLocaleString()}</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default NotificationManager;