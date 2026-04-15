import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import { 
  Search, Briefcase, MapPin, Loader2, ExternalLink, Sparkles, 
  Upload, ChevronRight, CheckCircle2, XCircle, BookOpen, 
  Target, TrendingUp, ArrowLeft, FileText, PlayCircle, LogOut, User
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth } from './firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';

// --- Types ---
type Screen = 'HOME' | 'INPUT' | 'RESULTS' | 'SKILL_GAP' | 'LEARNING' | 'PROFILE';

interface JobMatch {
  id: string;
  title: string;
  company: string;
  location: string;
  postedDate?: string;
  matchPercentage: number;
  matchedSkills: string[];
  missingSkills: string[];
  description: string;
  applyUrl: string;
}

interface CareerPath {
  role: string;
  gapLevel: string;
  missingSkills: string[];
}

interface Course {
  title: string;
  platform: string;
  url: string;
  level: string;
  syllabus: string[];
}

interface LearningPlan {
  targetRole: string;
  currentMatch: number;
  expectedMatch: number;
  skillsToLearn: {
    skill: string;
    courses: Course[];
  }[];
}

// --- Main App Component ---
export default function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('HOME');
  
  // Form State
  const [location, setLocation] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [experience, setExperience] = useState('0-1 years');
  const [jobType, setJobType] = useState('Full-time');
  const [workMode, setWorkMode] = useState('Remote');
  const [manualSkills, setManualSkills] = useState<{name: string, level: string}[]>([{name: '', level: 'Beginner'}]);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [resumeBase64, setResumeBase64] = useState<string>('');

  // App State
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [jobs, setJobs] = useState<JobMatch[]>([]);
  const [careerPaths, setCareerPaths] = useState<CareerPath[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobMatch | null>(null);
  const [learningPlan, setLearningPlan] = useState<LearningPlan | null>(null);

  // Auth State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // --- Handlers ---

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setResumeFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = (reader.result as string).split(',')[1];
        setResumeBase64(base64String);
      };
      reader.readAsDataURL(file);
    }
  };

  const addManualSkill = () => {
    setManualSkills([...manualSkills, {name: '', level: 'Beginner'}]);
  };

  const updateManualSkill = (index: number, field: 'name' | 'level', value: string) => {
    const newSkills = [...manualSkills];
    newSkills[index][field] = value;
    setManualSkills(newSkills);
  };

  const removeManualSkill = (index: number) => {
    const newSkills = [...manualSkills];
    newSkills.splice(index, 1);
    setManualSkills(newSkills);
  };

  // --- API Calls ---
  const findJobs = async () => {
    setLoading(true);
    setErrorMsg('');
    setLoadingMsg('Searching for live job postings from LinkedIn and other sources...');
    
    try {
      let expQuery = '';
      if (experience.includes('Fresher')) expQuery = 'entry level';
      else if (experience.includes('1-3')) expQuery = 'junior';
      else if (experience.includes('3-5')) expQuery = 'senior';

      let modeQuery = workMode !== 'Onsite' ? workMode : '';
      let typeQuery = jobType !== 'Full-time' ? jobType : '';

      const queryParts = [jobRole, expQuery, modeQuery, typeQuery, 'in', location].filter(Boolean);
      const query = encodeURIComponent(queryParts.join(' '));
      
      const url = `https://jsearch.p.rapidapi.com/search?query=${query}&page=1&num_pages=1`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-RapidAPI-Key': 'd0c809dad6msh7399476cf38b57dp137674jsn4eba85fef8c1',
          'X-RapidAPI-Host': 'jsearch.p.rapidapi.com'
        }
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to fetch jobs from JSearch API');
      }

      const apiJobs = result.data || [];
      
      if (apiJobs.length === 0) {
         throw new Error("No jobs found for this criteria.");
      }
      
      // Limit to 10 jobs to save API usage
      const limitedJobs = apiJobs.slice(0, 10);
      
      const userSkills = manualSkills.map(s => s.name).filter(Boolean);
      const commonTech = ['React', 'Python', 'Java', 'AWS', 'Docker', 'Kubernetes', 'SQL', 'NoSQL', 'Azure', 'GCP', 'TypeScript', 'Node.js', 'Machine Learning', 'CI/CD', 'Agile', 'C++', 'C#', 'Spring Boot', 'Angular', 'Vue', 'Next.js', 'GraphQL', 'MongoDB', 'PostgreSQL', 'Redis', 'Kafka', 'Terraform', 'Linux', 'Git', 'HTML', 'CSS', 'JavaScript', 'Go', 'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'Android', 'iOS', 'Flutter', 'React Native', 'Figma', 'UI/UX', 'Data Science', 'Data Engineering', 'Spark', 'Hadoop', 'Tableau', 'Power BI'];

      const mappedJobs: JobMatch[] = limitedJobs.map((job: any) => {
        const desc = (job.job_description || '').toLowerCase();
        const title = (job.job_title || '').toLowerCase();
        
        // Find matched skills
        const matched = userSkills.filter(s => desc.includes(s.toLowerCase()) || title.includes(s.toLowerCase()));
        
        // Find all tech mentioned in the job description
        const jobTech = commonTech.filter(tech => desc.includes(tech.toLowerCase()) || title.includes(tech.toLowerCase()));
        
        // Find missing skills (tech required by job but not in user skills)
        const missing = jobTech.filter(tech => 
          !userSkills.some(us => us.toLowerCase() === tech.toLowerCase())
        ).slice(0, 5);

        // Calculate a more accurate match percentage
        let matchScore = 0;
        
        // Base score from user skills matched
        if (userSkills.length > 0) {
          matchScore += (matched.length / userSkills.length) * 40; // Up to 40% from user skills
        } else {
          matchScore += 20; // Default base if no skills provided
        }

        // Score from job tech requirements
        if (jobTech.length > 0) {
          const jobTechMatched = jobTech.filter(tech => userSkills.some(us => us.toLowerCase() === tech.toLowerCase()));
          matchScore += (jobTechMatched.length / jobTech.length) * 40; // Up to 40% from job requirements
        } else {
          matchScore += 30; // If job has no specific tech mentioned, give a bonus
        }

        // Adjust score based on experience level match
        if (experience.includes('Fresher') && (desc.includes('entry level') || desc.includes('junior') || desc.includes('fresher') || desc.includes('0-1'))) {
          matchScore += 10;
        } else if (experience.includes('1-3') && (desc.includes('1-3') || desc.includes('1+') || desc.includes('2+'))) {
          matchScore += 10;
        } else if (experience.includes('3-5') && (desc.includes('3+') || desc.includes('4+') || desc.includes('5+') || desc.includes('senior'))) {
          matchScore += 10;
        }

        // Adjust score based on work mode
        if (workMode.toLowerCase() === 'remote' && (desc.includes('remote') || job.job_is_remote)) {
          matchScore += 10;
        }

        const finalMatch = Math.min(98, Math.max(25, Math.round(matchScore)));

        // Format date
        let postedDate = "Recently";
        if (job.job_posted_at_datetime_utc) {
          const daysAgo = Math.floor((new Date().getTime() - new Date(job.job_posted_at_datetime_utc).getTime()) / (1000 * 3600 * 24));
          postedDate = daysAgo === 0 ? "Today" : `${daysAgo} days ago`;
        }

        return {
          id: job.job_id || Math.random().toString(36).substr(2, 9),
          title: job.job_title || jobRole,
          company: job.employer_name || "Unknown Company",
          location: `${job.job_city || ''} ${job.job_state || ''}`.trim() || location,
          postedDate: postedDate,
          matchPercentage: finalMatch,
          matchedSkills: matched.length > 0 ? matched : (userSkills.length > 0 ? [userSkills[0]] : ['General Skills']),
          missingSkills: missing.length > 0 ? missing : ['Domain Specific Knowledge', 'Advanced Tooling'],
          description: job.job_description ? job.job_description.substring(0, 600) + '...' : 'No description available.',
          applyUrl: job.job_apply_link || job.job_google_link || `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent((job.employer_name || '') + ' ' + (job.job_title || ''))}`
        };
      });

      if (mappedJobs.length === 0) {
         throw new Error("No jobs found");
      }

      const fallbackPaths = [
        { role: "Senior " + (jobRole || "Professional"), gapLevel: "Medium", missingSkills: ["Leadership", "System Design", "Project Management"] },
        { role: "Lead " + (jobRole || "Professional"), gapLevel: "High", missingSkills: ["Architecture", "Team Management", "Strategy"] }
      ];

      // Sort jobs by match percentage (highest first)
      mappedJobs.sort((a, b) => b.matchPercentage - a.matchPercentage);

      setJobs(mappedJobs);
      setCareerPaths(fallbackPaths);
      setCurrentScreen('RESULTS');
      
    } catch (error: any) {
      console.error('Error finding jobs:', error);
      setErrorMsg(error.message || 'Failed to fetch live jobs. Please try adjusting your search criteria.');
    } finally {
      setLoading(false);
    }
  };

  const generateLearningPlan = async (job: JobMatch) => {
    setLoading(true);
    setLoadingMsg(`Creating a personalized learning path for ${job.title}...`);
    setSelectedJob(job);
    
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const prompt = `I want to apply for the "${job.title}" role at ${job.company}.
      My current match is ${job.matchPercentage}%.
      I am missing these skills: ${job.missingSkills.join(', ')}.
      
      Create a detailed learning plan to help me acquire these missing skills.
      For each missing skill, recommend 1-2 specific online courses (e.g., from Coursera, Udemy) with a realistic syllabus/topics to cover.
      Estimate what my new match percentage will be after completing this learning plan.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              targetRole: { type: Type.STRING },
              currentMatch: { type: Type.NUMBER },
              expectedMatch: { type: Type.NUMBER },
              skillsToLearn: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    skill: { type: Type.STRING },
                    courses: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          platform: { type: Type.STRING },
                          url: { type: Type.STRING },
                          level: { type: Type.STRING },
                          syllabus: { type: Type.ARRAY, items: { type: Type.STRING } }
                        },
                        required: ["title", "platform", "url", "level", "syllabus"]
                      }
                    }
                  },
                  required: ["skill", "courses"]
                }
              }
            },
            required: ["targetRole", "currentMatch", "expectedMatch", "skillsToLearn"]
          }
        }
      });

      const data = JSON.parse(response.text || '{}');
      setLearningPlan(data);
      setCurrentScreen('LEARNING');
      
    } catch (error: any) {
      console.error('Error generating learning plan:', error);
      
      // Fallback learning plan if API fails
      const fallbackPlan = {
        targetRole: job.title,
        currentMatch: job.matchPercentage,
        expectedMatch: Math.min(100, job.matchPercentage + 15),
        skillsToLearn: job.missingSkills.map(skill => ({
          skill,
          courses: [
            {
              title: `Complete ${skill} Masterclass`,
              platform: "Coursera",
              url: "https://www.coursera.org/search?query=" + encodeURIComponent(skill),
              level: "Beginner to Advanced",
              syllabus: ["Introduction to " + skill, "Core Concepts", "Advanced Patterns", "Real-world Projects"]
            }
          ]
        }))
      };
      
      setLearningPlan(fallbackPlan);
      setCurrentScreen('LEARNING');
      
    } finally {
      setLoading(false);
    }
  };

  // --- UI Components ---

  const Header = () => (
    <header className="bg-white border-b border-zinc-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
        <div className={`flex items-center gap-2 cursor-pointer`} onClick={() => setCurrentScreen('HOME')}>
          <Target className="w-5 h-5 text-zinc-900" />
          <h1 className="text-lg font-bold tracking-tight text-zinc-900">SkillMatch AI</h1>
        </div>
        <div className="flex items-center gap-3">
          {currentScreen !== 'HOME' && currentUser && (
            <button 
              onClick={() => setCurrentScreen('HOME')}
              className="text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 px-3 py-1.5 rounded-md transition-colors"
            >
              Start Over
            </button>
          )}
          {currentUser && (
            <button 
              onClick={() => setCurrentScreen('PROFILE')}
              className="text-xs font-medium text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5" /> Profile
            </button>
          )}
        </div>
      </div>
    </header>
  );

  const LoadingOverlay = () => (
    <AnimatePresence>
      {loading && (
        <motion.div 
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 bg-white/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center"
        >
          <div className="bg-white p-8 rounded-2xl shadow-xl border border-zinc-100 flex flex-col items-center max-w-sm text-center">
            <Loader2 className="w-12 h-12 text-zinc-900 animate-spin mb-4" />
            <h3 className="text-lg font-semibold text-zinc-900 mb-2">Processing...</h3>
            <p className="text-sm text-zinc-500">{loadingMsg}</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  // --- Screens ---

  const renderHome = () => (
    <motion.div 
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto px-4 py-20 text-center"
    >
      <div className="mb-16">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 text-zinc-800 text-xs font-semibold mb-6 border border-zinc-200">
          <Sparkles className="w-3.5 h-3.5" /> AI-Powered Matching
        </div>
        <h2 className="text-4xl md:text-5xl font-extrabold text-zinc-900 tracking-tight mb-6">
          Bridge the gap between <br className="hidden md:block"/> your skills and your dream job.
        </h2>
        <p className="text-lg text-zinc-500 max-w-2xl mx-auto mb-10">
          Analyze your profile against live market data. Discover perfect roles, identify missing skills, and get a personalized learning roadmap.
        </p>
        <button 
          onClick={() => setCurrentScreen('INPUT')}
          className="bg-zinc-900 text-white font-medium text-sm px-8 py-3.5 rounded-full shadow-sm hover:bg-zinc-800 hover:shadow transition-all flex items-center gap-2 mx-auto"
        >
          Start Your Journey <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl mx-auto">
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm text-left flex flex-col items-start">
          <div className="w-10 h-10 bg-zinc-100 text-zinc-900 rounded-xl flex items-center justify-center mb-4 border border-zinc-200">
            <Search className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-zinc-900 text-base mb-2">Live Market Data</h3>
          <p className="text-sm text-zinc-500 leading-relaxed">We scan real, active job postings to find roles that perfectly align with your current skill set.</p>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm text-left flex flex-col items-start">
          <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center mb-4 border border-emerald-100">
            <Target className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-zinc-900 text-base mb-2">Precision Gap Analysis</h3>
          <p className="text-sm text-zinc-500 leading-relaxed">Instantly see which critical skills you are missing to become a top-tier candidate for your target role.</p>
        </div>
        <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm text-left flex flex-col items-start">
          <div className="w-10 h-10 bg-violet-50 text-violet-600 rounded-xl flex items-center justify-center mb-4 border border-violet-100">
            <BookOpen className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-zinc-900 text-base mb-2">Curated Learning</h3>
          <p className="text-sm text-zinc-500 leading-relaxed">Receive a personalized, actionable learning plan with specific courses to bridge your skill gaps.</p>
        </div>
      </div>
    </motion.div>
  );

  const renderInput = () => (
    <motion.div 
      initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
      className="max-w-3xl mx-auto px-4 py-8"
    >
      <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
        <div className="bg-zinc-50 px-6 py-4 border-b border-zinc-200 flex items-center gap-2 text-zinc-900">
          <Sparkles className="w-5 h-5 text-zinc-700" />
          <h2 className="text-lg font-semibold">Tell us about yourself</h2>
        </div>
        
        <div className="p-6 space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1.5">Target Job Role</label>
              <input 
                type="text" value={jobRole} onChange={e => setJobRole(e.target.value)}
                placeholder="e.g. Software Developer"
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1.5">Location</label>
              <input 
                type="text" value={location} onChange={e => setLocation(e.target.value)}
                placeholder="e.g. Bangalore, Remote"
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1.5">Experience Level</label>
              <select 
                value={experience} onChange={e => setExperience(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none bg-white"
              >
                <option>0-1 years (Fresher)</option>
                <option>1-3 years</option>
                <option>3-5 years</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1.5">Job Type</label>
              <select 
                value={jobType} onChange={e => setJobType(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none bg-white"
              >
                <option>Full-time</option>
                <option>Internship</option>
                <option>Part-time</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1.5">Work Mode</label>
              <select 
                value={workMode} onChange={e => setWorkMode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none bg-white"
              >
                <option>Remote</option>
                <option>Onsite</option>
                <option>Hybrid</option>
              </select>
            </div>
          </div>

          <hr className="border-zinc-200" />

          {/* Resume Upload */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-3">Upload Your Resume (Optional)</label>
            <div className="border-2 border-dashed border-zinc-300 rounded-xl p-6 flex flex-col items-center justify-center bg-zinc-50 hover:bg-zinc-100 transition-colors relative">
              <input 
                type="file" 
                accept=".pdf,.txt"
                onChange={handleFileUpload}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <Upload className="w-8 h-8 text-zinc-400 mb-2" />
              <p className="text-sm font-medium text-zinc-700">
                {resumeFile ? resumeFile.name : 'Choose File or drag and drop'}
              </p>
              <p className="text-xs text-zinc-500 mt-1">PDF or TXT up to 5MB</p>
            </div>
          </div>

          <div className="flex items-center justify-center">
            <span className="text-sm font-medium text-zinc-400 bg-white px-4">OR</span>
          </div>

          {/* Manual Skills */}
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-3">Enter Your Skills Manually:</label>
            <div className="space-y-3">
              {manualSkills.map((skill, idx) => (
                <div key={idx} className="flex gap-3">
                  <input 
                    type="text" 
                    value={skill.name}
                    onChange={e => updateManualSkill(idx, 'name', e.target.value)}
                    placeholder="e.g. React, Python"
                    className="flex-1 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none"
                  />
                  <select 
                    value={skill.level}
                    onChange={e => updateManualSkill(idx, 'level', e.target.value)}
                    className="w-40 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none bg-white"
                  >
                    <option>Beginner</option>
                    <option>Intermediate</option>
                    <option>Advanced</option>
                  </select>
                  {manualSkills.length > 1 && (
                    <button 
                      onClick={() => removeManualSkill(idx)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <XCircle className="w-5 h-5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button 
              onClick={addManualSkill}
              className="mt-3 text-sm font-medium text-zinc-600 hover:text-zinc-900 flex items-center gap-1"
            >
              + Add another skill
            </button>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl flex items-start gap-3">
              <XCircle className="w-5 h-5 mt-0.5 shrink-0" />
              <div>
                <h4 className="font-semibold">Error</h4>
                <p className="text-sm mt-1">{errorMsg}</p>
              </div>
            </div>
          )}

          <button 
            onClick={findJobs}
            disabled={!jobRole || !location}
            className="w-full bg-zinc-900 text-white font-medium text-sm py-3 rounded-xl shadow-sm hover:bg-zinc-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
          >
            Find Jobs Near Me <Search className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.div>
  );

  const renderResults = () => (
    <motion.div 
      initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
      className="max-w-7xl mx-auto px-4 py-8"
    >
      <div className="flex items-center gap-4 mb-8">
        <button onClick={() => setCurrentScreen('INPUT')} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
          <ArrowLeft className="w-5 h-5 text-zinc-600" />
        </button>
        <h2 className="text-2xl font-bold text-zinc-900">Job Matches in {location}</h2>
      </div>

      <div className="max-w-4xl mx-auto space-y-6">
        {/* Job Matches */}
        <div className="space-y-6">
          {jobs.map((job) => (
            <div key={job.id} className="bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden hover:shadow-md transition-shadow">
              <div className="p-6">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-bold text-zinc-900">{job.title}</h3>
                    <p className="text-zinc-600 flex items-center gap-1 mt-1">
                      <Briefcase className="w-4 h-4" /> {job.company} • <MapPin className="w-4 h-4 ml-2" /> {job.location}
                      {job.postedDate && (
                        <span className="ml-2 text-zinc-600 font-medium text-sm bg-zinc-100 px-2 py-0.5 rounded-md">
                          {job.postedDate}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="bg-emerald-100 text-emerald-700 font-bold px-3 py-1 rounded-full text-sm flex items-center gap-1">
                    {job.matchPercentage}% Match
                  </div>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 mt-0.5 shrink-0" />
                    <p className="text-sm text-zinc-700">
                      <span className="font-semibold">Matched Skills:</span> {job.matchedSkills.join(', ')}
                    </p>
                  </div>
                  {job.missingSkills.length > 0 && (
                    <div className="flex items-start gap-2">
                      <TrendingUp className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" />
                      <p className="text-sm text-zinc-700">
                        <span className="font-semibold">Missing Skills:</span> {job.missingSkills.join(', ')}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-3">
                  <a 
                    href={job.applyUrl} target="_blank" rel="noreferrer"
                    className="bg-zinc-900 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-zinc-800 transition-colors flex items-center gap-2"
                  >
                    Apply Now <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button 
                    onClick={() => {
                      setSelectedJob(job);
                      setCurrentScreen('SKILL_GAP');
                    }}
                    className="bg-white text-zinc-700 border border-zinc-300 px-5 py-2 rounded-lg text-sm font-medium hover:bg-zinc-50 transition-colors"
                  >
                    View Skill Gap
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );

  const renderSkillGap = () => {
    if (!selectedJob) return null;
    return (
      <motion.div 
        initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
        className="max-w-4xl mx-auto px-4 py-8"
      >
        <div className="flex items-center gap-4 mb-8">
          <button onClick={() => setCurrentScreen('RESULTS')} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
            <ArrowLeft className="w-5 h-5 text-zinc-600" />
          </button>
          <h2 className="text-2xl font-bold text-zinc-900">Skill Gap & Learning Guidance</h2>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
          <div className="bg-zinc-900 px-8 py-8 text-white">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-2xl font-bold">{selectedJob.title}</h3>
                <p className="text-zinc-400 mt-1">{selectedJob.company} • {selectedJob.location}</p>
              </div>
              <div className="bg-white/10 px-4 py-2 rounded-lg font-bold text-lg">
                {selectedJob.matchPercentage}% Match
              </div>
            </div>
          </div>

          <div className="p-8">
            <h4 className="font-semibold text-zinc-900 mb-4 text-lg">Job Description Snippet</h4>
            <p className="text-zinc-600 mb-8 leading-relaxed bg-zinc-50 p-4 rounded-xl border border-zinc-100">
              {selectedJob.description}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
              <div>
                <h4 className="font-semibold text-zinc-900 mb-4 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" /> You Have
                </h4>
                <ul className="space-y-2">
                  {selectedJob.matchedSkills.map((skill, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-slate-600 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-100">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> {skill}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-amber-500" /> You Need
                </h4>
                <ul className="space-y-2">
                  {selectedJob.missingSkills.map((skill, idx) => (
                    <li key={idx} className="flex items-center gap-2 text-slate-600 bg-amber-50 px-3 py-2 rounded-lg border border-amber-100">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> {skill}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="bg-zinc-50 rounded-2xl p-6 border border-zinc-200 flex flex-col md:flex-row items-center justify-between gap-6">
              <div>
                <h4 className="font-bold text-zinc-900 text-lg mb-1">Ready to close the gap?</h4>
                <p className="text-zinc-600">Get a personalized learning plan to master the missing skills and increase your match score.</p>
              </div>
              <button 
                onClick={() => generateLearningPlan(selectedJob)}
                className="bg-zinc-900 text-white px-8 py-3 rounded-xl font-bold hover:bg-zinc-800 transition-colors shrink-0 shadow-md flex items-center gap-2"
              >
                Start Learning <BookOpen className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    );
  };

  const renderLearningDashboard = () => {
    if (!learningPlan) return null;
    return (
      <motion.div 
        initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
        className="max-w-5xl mx-auto px-4 py-8"
      >
        <div className="flex items-center gap-4 mb-8">
          <button onClick={() => setCurrentScreen('SKILL_GAP')} className="p-2 hover:bg-zinc-100 rounded-full transition-colors">
            <ArrowLeft className="w-5 h-5 text-zinc-600" />
          </button>
          <h2 className="text-2xl font-bold text-zinc-900">Learning Dashboard – Skill Improvement Plan</h2>
        </div>

        {/* Progress Header */}
        <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-8 mb-8">
          <div className="flex items-center gap-3 mb-6">
            <Briefcase className="w-6 h-6 text-zinc-900" />
            <h3 className="text-xl font-bold text-zinc-900">Target Role: {learningPlan.targetRole}</h3>
          </div>
          
          <div className="flex flex-col md:flex-row items-center justify-center gap-8 md:gap-16">
            <div className="text-center">
              <p className="text-sm font-medium text-slate-500 mb-2">Current Match</p>
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#e2e8f0" strokeWidth="3" />
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#10b981" strokeWidth="3" strokeDasharray={`${learningPlan.currentMatch}, 100`} />
                </svg>
                <span className="absolute text-2xl font-bold text-slate-900">{learningPlan.currentMatch}%</span>
              </div>
            </div>
            
            <div className="hidden md:flex flex-col items-center text-slate-400">
              <ArrowLeft className="w-8 h-8 transform rotate-180" />
              <span className="text-xs font-medium mt-2">After Learning</span>
            </div>

            <div className="text-center">
              <p className="text-sm font-medium text-slate-500 mb-2">Expected Match</p>
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#e2e8f0" strokeWidth="3" />
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#3b82f6" strokeWidth="3" strokeDasharray={`${learningPlan.expectedMatch}, 100`} />
                </svg>
                <span className="absolute text-2xl font-bold text-slate-900">{learningPlan.expectedMatch}%</span>
              </div>
            </div>
          </div>
          <p className="text-center text-zinc-600 mt-6 bg-zinc-50 py-3 rounded-lg border border-zinc-100">
            Complete the following learning paths to improve your skills and job match score.
          </p>
        </div>

        {/* Courses List */}
        <div className="space-y-6">
          {learningPlan.skillsToLearn.map((skillPlan, idx) => (
            <div key={idx} className="bg-white rounded-2xl shadow-sm border border-zinc-200 overflow-hidden">
              <div className="bg-zinc-50 px-6 py-4 border-b border-zinc-200 flex justify-between items-center">
                <h4 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-zinc-900" /> Learn {skillPlan.skill}
                </h4>
              </div>
              <div className="p-6">
                <div className="space-y-6">
                  {skillPlan.courses.map((course, cIdx) => (
                    <div key={cIdx} className="flex flex-col md:flex-row gap-6 items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <PlayCircle className="w-5 h-5 text-zinc-400" />
                          <h5 className="font-semibold text-zinc-900">{course.title}</h5>
                        </div>
                        <div className="pl-7 border-l-2 border-zinc-100 ml-2.5 space-y-2">
                          {course.syllabus.map((item, sIdx) => (
                            <div key={sIdx} className="flex items-center gap-2 text-sm text-zinc-600">
                              <div className="w-1.5 h-1.5 rounded-full bg-zinc-300"></div>
                              {item}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="w-full md:w-64 shrink-0">
                        <a 
                          href={course.url} target="_blank" rel="noreferrer"
                          className={`w-full flex items-center justify-between px-4 py-3 rounded-xl font-medium text-white transition-colors ${
                            course.platform.toLowerCase().includes('coursera') ? 'bg-blue-600 hover:bg-blue-700' :
                            course.platform.toLowerCase().includes('udemy') ? 'bg-purple-600 hover:bg-purple-700' :
                            'bg-zinc-800 hover:bg-zinc-900'
                          }`}
                        >
                          <span>{course.platform}</span>
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        <p className="text-xs text-center text-zinc-500 mt-2">Recommended Level: {course.level}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex justify-center gap-4">
          <button 
            onClick={() => setCurrentScreen('RESULTS')}
            className="px-6 py-3 rounded-xl font-medium text-zinc-700 bg-white border border-zinc-300 hover:bg-zinc-50 transition-colors"
          >
            Back to Job Results
          </button>
        </div>
      </motion.div>
    );
  };

  const renderProfile = () => (
    <motion.div 
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className="max-w-2xl mx-auto px-4 py-12"
    >
      <div className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-8">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-16 h-16 bg-zinc-100 rounded-full flex items-center justify-center">
            <User className="w-8 h-8 text-zinc-900" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-zinc-900">Your Profile</h2>
            <p className="text-zinc-500">{currentUser?.email}</p>
          </div>
        </div>

        <hr className="border-zinc-200 mb-8" />

        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-zinc-900 mb-2">Account Settings</h3>
            <p className="text-sm text-zinc-600 mb-4">Manage your account details and preferences.</p>
            <button 
              onClick={() => {
                signOut(auth);
                setCurrentScreen('HOME');
              }}
              className="bg-red-50 text-red-600 border border-red-200 px-6 py-3 rounded-xl font-medium hover:bg-red-100 transition-colors flex items-center gap-2"
            >
              <LogOut className="w-5 h-5" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      if (isLoginMode) {
        await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
      } else {
        await createUserWithEmailAndPassword(auth, loginEmail, loginPassword);
      }
    } catch (err: any) {
      setLoginError(err.message || 'Authentication failed');
    }
  };

  const renderLogin = () => (
    <div className="min-h-[80vh] flex items-center justify-center px-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full border border-zinc-200"
      >
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 bg-zinc-100 rounded-2xl flex items-center justify-center">
            <Target className="w-8 h-8 text-zinc-900" />
          </div>
        </div>
        <h2 className="text-2xl font-bold text-center text-zinc-900 mb-2">
          {isLoginMode ? 'Welcome Back' : 'Create Account'}
        </h2>
        <p className="text-center text-zinc-500 mb-8">
          {isLoginMode ? 'Sign in to find your perfect job match' : 'Sign up to start matching your skills'}
        </p>

        {loginError && (
          <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-6 flex items-start gap-2">
            <XCircle className="w-5 h-5 shrink-0" />
            <span>{loginError}</span>
          </div>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1.5">Email</label>
            <input 
              type="email" 
              required
              value={loginEmail}
              onChange={e => setLoginEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1.5">Password</label>
            <input 
              type="password" 
              required
              value={loginPassword}
              onChange={e => setLoginPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:ring-2 focus:ring-zinc-900 outline-none"
              placeholder="••••••••"
            />
          </div>
          <button 
            type="submit"
            className="w-full bg-zinc-900 text-white font-medium text-sm py-3 rounded-xl hover:bg-zinc-800 transition-colors mt-2"
          >
            {isLoginMode ? 'Sign In' : 'Sign Up'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button 
            onClick={() => setIsLoginMode(!isLoginMode)}
            className="text-sm text-zinc-600 hover:text-zinc-900 font-medium"
          >
            {isLoginMode ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
          </button>
        </div>
      </motion.div>
    </div>
  );

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-zinc-900 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900 pb-12">
      <Header />
      <LoadingOverlay />
      <main>
        {!currentUser ? renderLogin() : (
          <>
            {currentScreen === 'HOME' && renderHome()}
            {currentScreen === 'INPUT' && renderInput()}
            {currentScreen === 'RESULTS' && renderResults()}
            {currentScreen === 'SKILL_GAP' && renderSkillGap()}
            {currentScreen === 'LEARNING' && renderLearningDashboard()}
            {currentScreen === 'PROFILE' && renderProfile()}
          </>
        )}
      </main>
    </div>
  );
}
