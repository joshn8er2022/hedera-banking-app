
# Hedera Banking Application

A modern banking application built with FastAPI backend and React frontend, featuring simulated Hedera blockchain integration for secure and efficient financial transactions.

## 🏦 Features

- **User Authentication**: Secure JWT-based login and registration system
- **Account Management**: Create and manage multiple bank accounts
- **Transaction Processing**: Send and receive money with real-time updates
- **Hedera Integration**: Simulated Hedera blockchain connectivity for transaction verification
- **Modern UI**: Clean and intuitive React-based user interface
- **RESTful API**: Comprehensive FastAPI backend with automatic documentation

## 🚀 Tech Stack

### Backend
- **FastAPI**: Modern, fast web framework for building APIs
- **SQLite**: Lightweight database for development
- **SQLAlchemy**: Database ORM for Python
- **JWT Authentication**: Secure token-based authentication
- **Hedera SDK**: Simulated integration with Hedera blockchain network

### Frontend
- **React 18**: Modern React with hooks
- **TypeScript**: Type-safe development
- **Vite**: Fast build tool and dev server
- **Tailwind CSS**: Utility-first CSS framework
- **Axios**: HTTP client for API communication

## 📋 Prerequisites

- Python 3.9+ 
- Node.js 16+
- npm or yarn package manager

## 🛠️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/hedera-banking-app.git
cd hedera-banking-app
```

### 2. Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run the backend server
python run.py
```

The backend will start on `http://localhost:8002`

### 3. Frontend Setup

```bash
# Navigate to frontend directory (in a new terminal)
cd frontend

# Install dependencies
npm install
# or
yarn install

# Start the development server
npm run dev
# or
yarn dev
```

The frontend will start on `http://localhost:3000`

## 🔧 Configuration

### Backend Configuration

The backend uses environment variables for configuration. Create a `.env` file in the backend directory with:

```env
SECRET_KEY=your-secret-key-here
DATABASE_URL=sqlite:///./database/banking.db
HEDERA_ACCOUNT_ID=your-hedera-account-id
HEDERA_PRIVATE_KEY=your-hedera-private-key
```

### Frontend Configuration

The frontend automatically proxies API requests to the backend running on port 8002.

## 🏃 Running the Application

1. **Start the Backend**: 
   ```bash
   cd backend && python run.py
   ```

2. **Start the Frontend**:
   ```bash
   cd frontend && npm run dev
   ```

3. **Access the Application**:
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8002
   - API Documentation: http://localhost:8002/docs

## 📚 API Documentation

Once the backend is running, visit `http://localhost:8002/docs` for interactive API documentation powered by Swagger UI.

### Key Endpoints

- `POST /auth/register` - User registration
- `POST /auth/login` - User login
- `GET /accounts/` - Get user accounts
- `POST /accounts/` - Create new account
- `POST /transactions/send` - Send money
- `GET /transactions/` - Transaction history

## 🧪 Testing

### Test Account

For testing purposes, use these credentials:
- **Email**: john@doe.com
- **Password**: johndoe123

## 🏗️ Project Structure

```
hedera-banking-app/
├── backend/
│   ├── app/
│   │   ├── api/          # API routes
│   │   ├── core/         # Configuration and database
│   │   ├── models/       # Database models
│   │   ├── services/     # Business logic
│   │   └── schemas.py    # Pydantic schemas
│   ├── database/         # SQLite database
│   ├── requirements.txt
│   └── run.py           # Server entry point
├── frontend/
│   ├── src/
│   │   ├── components/   # React components
│   │   ├── contexts/     # React contexts
│   │   ├── services/     # API services
│   │   └── types/        # TypeScript types
│   ├── public/          # Static assets
│   └── package.json
└── README.md
```

## 🔐 Security Features

- JWT-based authentication
- Password hashing with bcrypt
- CORS protection
- Input validation and sanitization
- Secure API endpoints

## 🌟 Future Enhancements

- [ ] Real Hedera blockchain integration
- [ ] Multi-currency support  
- [ ] Advanced transaction analytics
- [ ] Mobile app development
- [ ] Enhanced security features
- [ ] Integration with external banking APIs

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/new-feature`)
3. Commit your changes (`git commit -am 'Add new feature'`)
4. Push to the branch (`git push origin feature/new-feature`)
5. Create a Pull Request

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 📞 Support

For support and questions, please open an issue in the GitHub repository or contact the development team.

---

**Note**: This application includes simulated Hedera blockchain integration for demonstration purposes. For production use, ensure proper Hedera network configuration and security measures.
