import React, { useState, useEffect } from 'react';
import { invoke } from '@forge/bridge';

const BudgetManager = () => {
    const [projects, setProjects] = useState([]);
    const [filteredProjects, setFilteredProjects] = useState([]);
    const [selectedProject, setSelectedProject] = useState('');
    const [budgetData, setBudgetData] = useState(null);
    const [jiraBudgetData, setJiraBudgetData] = useState(null);
    const [newExpense, setNewExpense] = useState({ description: '', amount: '' });
    const [showConfirm, setShowConfirm] = useState(false);
    const [pendingExpense, setPendingExpense] = useState(null);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        loadProjects();
    }, []);

    useEffect(() => {
        if (selectedProject) {
            loadBudgetData();
            loadJiraBudgetData();
        }
    }, [selectedProject]);

    useEffect(() => {
        if (searchTerm) {
            const filtered = projects.filter(project =>
                project.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                project.key.toLowerCase().includes(searchTerm.toLowerCase())
            );
            setFilteredProjects(filtered);
        } else {
            setFilteredProjects(projects);
        }
    }, [searchTerm, projects]);

    const loadProjects = async () => {
        setLoading(true);
        try {
            const result = await invoke('getAllJiraProjects-function');
            if (result.success && result.projects && result.projects.length > 0) {
                setProjects(result.projects);
                setFilteredProjects(result.projects);
            } else {
                setProjects([]);
                setFilteredProjects([]);
            }
        } catch (error) {
            setMessage('Error loading projects');
            setProjects([]);
            setFilteredProjects([]);
        }
        setLoading(false);
    };

    const loadBudgetData = async () => {
        setLoading(true);
        try {
            const result = await invoke('getProjectBudget-function', { projectKey: selectedProject });
            if (result.success) {
                setBudgetData(result.budgetData);
            } else {
                setBudgetData({
                    initialBudget: 0,
                    expenses: [],
                    currentTotal: 0,
                    currency: 'USD'
                });
            }
        } catch (error) {
            setMessage('Error loading budget data');
            setBudgetData({
                initialBudget: 0,
                expenses: [],
                currentTotal: 0,
                currency: 'USD'
            });
        }
        setLoading(false);
    };

    const loadJiraBudgetData = async () => {
        try {
            const result = await invoke('getProjectBudgetFromJira-function', { projectKey: selectedProject });
            if (result.success) {
                setJiraBudgetData(result);
                
                if (result.found && budgetData && budgetData.initialBudget === 0) {
                    const usedSource = result.budgetSources.find(source => source.isUsed);
                    if (usedSource) {
                        setMessage(`Found budget in Jira: $${result.totalBudget.toLocaleString()}. Click "Initialize from Jira" to use it.`);

                    }
                }
            } else {
                setMessage(`Budget detection failed: ${result.error}`);
            }
        } catch (error) {
            setMessage('Error loading Jira budget data');
        }
    };

    const initializeBudgetFromJira = async () => {
        setLoading(true);
        try {
            const result = await invoke('initializeBudgetFromJira-function', { projectKey: selectedProject });
            if (result.success) {
                setBudgetData(result.budgetData);
                const usedSource = result.budgetData.budgetSources.find(source => source.isUsed);
                if (usedSource) {
                    setMessage(`Budget initialized successfully from ${usedSource.issueType} (${usedSource.issueKey})`);
                } else {
                    setMessage('Budget initialized successfully from Jira data');
                }
            } else {
                setMessage(result.error || 'Error initializing budget from Jira');
            }
        } catch (error) {
            setMessage('Error initializing budget from Jira');
        }
        setLoading(false);
    };

    const addExpense = () => {
        if (!newExpense.description || !newExpense.amount || newExpense.amount <= 0) {
            setMessage('Please enter valid description and amount');
            return;
        }

        setPendingExpense({ ...newExpense });
        setShowConfirm(true);
    };

    const confirmExpense = async () => {
        setLoading(true);
        try {
            const result = await invoke('addExpense-function', {
                projectKey: selectedProject,
                description: pendingExpense.description,
                amount: pendingExpense.amount
            });

            if (result.success) {
                setBudgetData(result.budgetData);
                setNewExpense({ description: '', amount: '' });
                setMessage('Expense added successfully');
            } else {
                setMessage(result.error || 'Error adding expense');
            }
        } catch (error) {
            setMessage('Error adding expense');
        }
        setLoading(false);
        setShowConfirm(false);
        setPendingExpense(null);
    };

    const cancelExpense = () => {
        setShowConfirm(false);
        setPendingExpense(null);
    };

    const getPercentage = () => {
        if (!budgetData || budgetData.initialBudget === 0) return 0;
        return (budgetData.currentTotal / budgetData.initialBudget) * 100;
    };

    const getPercentageClass = (percentage) => {
        if (percentage >= 100) return 'percentage-over';
        if (percentage >= 80) return 'percentage-high';
        if (percentage >= 50) return 'percentage-medium';
        if (percentage >= 30) return 'percentage-low';
        return 'percentage-ok';
    };

    const getBudgetStatus = () => {
        const percentage = getPercentage();
        if (percentage >= 100) return { status: 'Over budget', class: 'status-over' };
        if (percentage >= 80) return { status: 'Critical', class: 'status-critical' };
        if (percentage >= 50) return { status: 'Warning', class: 'status-warning' };
        if (percentage >= 30) return { status: 'Monitor', class: 'status-monitor' };
        return { status: 'Healthy', class: 'status-healthy' };
    };

    if (!selectedProject) {
        return (
            <div className="budget-manager">
                <h3>Budget management</h3>
                <p>Select a project to manage its budget and expenses</p>
                
                <div className="project-search-section">
                    <div className="search-box">
                        <input
                            type="text"
                            placeholder="Search projects by name or key..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="search-input"
                            disabled={loading}
                        />
                        {searchTerm && (
                            <button 
                                className="clear-search"
                                onClick={() => setSearchTerm('')}
                            >
                                ✕
                            </button>
                        )}
                    </div>
                    
                    <div className="projects-list">
                        {loading ? (
                            <div className="loading-projects">Loading projects...</div>
                        ) : filteredProjects.length === 0 ? (
                            <div className="no-projects">
                                {searchTerm ? 'No projects match your search' : 'No projects found'}
                            </div>
                        ) : (
                            <div className="projects-grid">
                                {filteredProjects.map(project => (
                                    <div 
                                        key={project.key}
                                        className="project-card"
                                        onClick={() => setSelectedProject(project.key)}
                                    >
                                        <div className="project-avatar">
                                            {project.avatarUrl ? (
                                                <img src={project.avatarUrl} alt={project.name} />
                                            ) : (
                                                <div className="project-avatar-placeholder">
                                                    {project.key.substring(0, 2).toUpperCase()}
                                                </div>
                                            )}
                                        </div>
                                        <div className="project-info">
                                            <div className="project-name">{project.name}</div>
                                            <div className="project-key">{project.key}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    const selectedProjectInfo = projects.find(p => p.key === selectedProject);
    const needsInitialization = !budgetData || budgetData.initialBudget === 0;
    const hasJiraBudget = jiraBudgetData && jiraBudgetData.found;
    const usedBudgetSource = hasJiraBudget ? jiraBudgetData.budgetSources.find(source => source.isUsed) : null;

    return (
        <div className="budget-manager">
            <div className="budget-header">
                <h3>Budget management</h3>
                <div className="project-selector">
                    <select 
                        value={selectedProject} 
                        onChange={(e) => setSelectedProject(e.target.value)}
                        className="project-select"
                        disabled={loading}
                    >
                        <option value="">Select project</option>
                        {projects.map(project => (
                            <option key={project.key} value={project.key}>
                                {project.name} ({project.key})
                            </option>
                        ))}
                    </select>
                    <button 
                        className="btn-secondary"
                        onClick={() => {
                            setSelectedProject('');
                            setSearchTerm('');
                        }}
                    >
                        Change project
                    </button>
                </div>
            </div>

            {selectedProjectInfo && (
                <div className="current-project">
                    <h4>
                        {selectedProjectInfo.name} 
                        <span className="project-key-badge">{selectedProjectInfo.key}</span>
                    </h4>
                </div>
            )}

            {message && (
                <div className={`message ${message.includes('Error') ? 'error' : message.includes('successfully') ? 'success' : 'info'}`}>
                    {message}
                </div>
            )}

            {needsInitialization ? (
                <div className="budget-initialization">
                    <div className="init-card">
                        <h4>Initialize project budget</h4>
                        
                        {hasJiraBudget ? (
                            <>
                                <div className="jira-budget-found">
                                    <p>We found budget information in Jira for this project:</p>
                                    <div className="jira-budget-details">
                                        <p><strong>Budget to use:</strong> ${jiraBudgetData.totalBudget.toLocaleString()}</p>
                                        <div className="budget-sources">
                                            <p><strong>Available budget sources:</strong></p>
                                            <div className="budget-source budget-source-used">
                                                <span className="source-type">Project</span>
                                                <span className="source-issue">{selectedProject}</span>
                                                <span className="source-budget">${jiraBudgetData.totalBudget.toLocaleString()}</span>
                                                <span className="source-used-badge">IN USE</span>
                                            </div>
                                        </div>
                                        
                                    </div>
                                    <button 
                                        onClick={initializeBudgetFromJira}
                                        disabled={loading}
                                        className="btn-primary"
                                    >
                                        {loading ? 'Initializing...' : 'Initialize from Jira data'}
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div className="no-jira-budget">
                                <p>No budget found in Jira for this project. Please make sure the project has Initiative or Project issues with the "Project Budget" field (customfield_10059) populated.</p>
                                <p>You can manually set a budget below:</p>
                                <div className="manual-budget-form">
                                    <input
                                        type="number"
                                        value={newExpense.amount}
                                        onChange={(e) => setNewExpense({...newExpense, amount: e.target.value})}
                                        placeholder="Set initial budget amount"
                                        className="budget-input"
                                        step="0.01"
                                        min="0"
                                    />
                                    <button 
                                        onClick={() => {
                                            if (newExpense.amount && newExpense.amount > 0) {
                                                setPendingExpense({ description: 'Initial budget', amount: newExpense.amount });
                                                setShowConfirm(true);
                                            }
                                        }}
                                        disabled={!newExpense.amount}
                                        className="btn-primary"
                                    >
                                        Set manual budget
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="budget-overview">
                    {hasJiraBudget && (
                        <div className="jira-budget-info">
                            <h4>Budget source</h4>
                            <div className="budget-sources">
                                <p>Using budget: <strong>${jiraBudgetData.totalBudget.toLocaleString()}</strong></p>
                                <div className="sources-list">
                                    <div className="budget-source budget-source-used">
                                        <span className="source-type">Project:</span>
                                        <span className="source-issue">{selectedProject}</span>
                                        <span className="source-budget">${jiraBudgetData.totalBudget.toLocaleString()}</span>
                                        <span className="source-used-badge">USING</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="budget-card">
                        <h4>Current budget status</h4>
                        <div className="budget-numbers">
                            <div className="budget-item">
                                <label>Initial budget:</label>
                                <span className="amount">${budgetData.initialBudget.toLocaleString()}</span>
                            </div>
                            <div className="budget-item">
                                <label>Current total expenses:</label>
                                <span className="amount">${budgetData.currentTotal.toLocaleString()}</span>
                            </div>
                            <div className="budget-item">
                                <label>Remaining budget:</label>
                                <span className="amount remaining">
                                    ${(budgetData.initialBudget - budgetData.currentTotal).toLocaleString()}
                                </span>
                            </div>
                            <div className="budget-item">
                                <label>Percentage used:</label>
                                <span className={`percentage ${getPercentageClass(getPercentage())}`}>
                                    {getPercentage().toFixed(2)}%
                                </span>
                            </div>
                        </div>

                        <div className="budget-progress">
                            <div className="progress-labels">
                                <span>0%</span>
                                <span>100%</span>
                            </div>
                            <div className="progress-bar">
                                <div 
                                    className={`progress-fill ${getPercentageClass(getPercentage())}`}
                                    style={{ width: `${Math.min(getPercentage(), 100)}%` }}
                                ></div>
                            </div>
                            <div className="progress-markers">
                                <span className="marker-30">30%</span>
                                <span className="marker-50">50%</span>
                                <span className="marker-80">80%</span>
                                <span className="marker-100">100%</span>
                            </div>
                        </div>

                        <div className="budget-status-display">
                            <span className={`status-badge ${getBudgetStatus().class}`}>
                                {getBudgetStatus().status}
                            </span>
                        </div>
                    </div>

                    <div className="add-expense-section">
                        <h4>Add new expense</h4>
                        <p className="section-description">
                            Once added, expenses cannot be edited or deleted for security and audit purposes.
                            Expenses will be deducted from the single project budget.
                        </p>
                        
                        <div className="expense-form">
                            <input
                                type="text"
                                value={newExpense.description}
                                onChange={(e) => setNewExpense({...newExpense, description: e.target.value})}
                                placeholder="Expense description"
                                className="expense-input"
                                disabled={loading}
                            />
                            <input
                                type="number"
                                value={newExpense.amount}
                                onChange={(e) => setNewExpense({...newExpense, amount: e.target.value})}
                                placeholder="Amount"
                                className="expense-input"
                                step="0.01"
                                min="0"
                                disabled={loading}
                            />
                            <button 
                                onClick={addExpense}
                                disabled={loading || !newExpense.description || !newExpense.amount}
                                className="btn-primary"
                            >
                                Add expense
                            </button>
                        </div>
                    </div>

                    <div className="expenses-history">
                        <h4>Expenses history ({budgetData.expenses.length})</h4>
                        {budgetData.expenses.length === 0 ? (
                            <div className="no-expenses">
                                <p>No expenses recorded yet</p>
                            </div>
                        ) : (
                            <div className="expenses-list">
                                {budgetData.expenses.slice().reverse().map(expense => (
                                    <div key={expense.id} className="expense-item">
                                        <div className="expense-main">
                                            <div className="expense-info">
                                                <strong className="expense-description">{expense.description}</strong>
                                                <span className="expense-separator"> - </span>
                                                <span className="expense-amount">${expense.amount.toLocaleString()}</span>
                                            </div>
                                            <div className="expense-date">
                                                {new Date(expense.date).toLocaleDateString('en-US', {
                                                    year: 'numeric',
                                                    month: 'short',
                                                    day: 'numeric',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                })}
                                            </div>
                                        </div>
                                        <div className="expense-meta">
                                            <span className="expense-percentage">
                                                {((expense.amount / budgetData.initialBudget) * 100).toFixed(2)}% of total budget
                                            </span>
                                            {expense.confirmed && <span className="confirmed-badge">Confirmed</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {showConfirm && (
                <div className="confirmation-modal">
                    <div className="modal-content">
                        <h4>Confirm expense</h4>
                        <div className="warning-message">
                            <strong>Important:</strong> Once added, this expense cannot be edited or deleted. 
                            Please verify the details below carefully.
                        </div>
                        <div className="expense-details">
                            <div className="detail-row">
                                <strong>Description:</strong>
                                <span>{pendingExpense.description}</span>
                            </div>
                            <div className="detail-row">
                                <strong>Amount:</strong>
                                <span>${pendingExpense.amount}</span>
                            </div>
                            <div className="detail-row">
                                <strong>Project:</strong>
                                <span>{selectedProject}</span>
                            </div>
                            {budgetData && budgetData.initialBudget > 0 && (
                                <>
                                    <div className="detail-row">
                                        <strong>New total:</strong>
                                        <span>${(budgetData.currentTotal + parseFloat(pendingExpense.amount)).toLocaleString()}</span>
                                    </div>
                                    <div className="detail-row">
                                        <strong>New percentage:</strong>
                                        <span>
                                            {(((budgetData.currentTotal + parseFloat(pendingExpense.amount)) / budgetData.initialBudget) * 100).toFixed(2)}%
                                        </span>
                                    </div>
                                    <div className="detail-row">
                                        <strong>Remaining budget:</strong>
                                        <span>
                                            ${(budgetData.initialBudget - (budgetData.currentTotal + parseFloat(pendingExpense.amount))).toLocaleString()}
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>
                        <div className="modal-actions">
                            <button onClick={cancelExpense} className="btn-secondary" disabled={loading}>
                                Cancel
                            </button>
                            <button onClick={confirmExpense} disabled={loading} className="btn-primary confirm-btn">
                                {loading ? 'Adding...' : 'Confirm and add expense'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BudgetManager;