
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Authentication Screens
import SplashScreen from '../screens/SplashScreen/SplashScreen';
import RegisterScreen from '../screens/RegisterScreen/RegisterScreen';
import Login from '../screens/Login/Login';
import ForgotPasswordScreen from '../screens/Auth/ForgotPasswordScreen';

// Onboarding Screens
import PatientOnboarding from '../screens/Onboarding/PatientOnboarding';
import DoctorOnboarding from '../screens/Onboarding/DoctorOnboarding';

// Dashboard Screens
import PatientDashboard from '../screens/DashBoard/PatientDashboard';
import DoctorDashboard from '../screens/DashBoard/DoctorDashboard';
import AdminDashboard from '../screens/Admin/AdminDashboard';
import AdminProfile from '../screens/Admin/AdminProfile';


// Profile Screens
import PatientProfile from '../screens/Profile/PatientProfile';
import DoctorProfile from '../screens/Profile/DoctorProfile';
import ChangePasswordScreen from '../screens/Profile/ChangePasswordScreen';

// Account Screens
import DeleteAccountScreen from '../screens/Account/DeleteAccountScreen';

// Medical Records Screen
import MedicalRecordsScreen from '../screens/MedicalRecords/MedicalRecordsScreen';
// notification 
import NotificationsScreen from '../screens/Notifications/NotificationsScreen';

import DiseasePredictionScreen from '../screens/DiseasePrediction/DiseasePredictionScreen';
import PredictionResultScreen from '../screens/DiseasePrediction/PredictionResultScreen';
import PredictionHistoryScreen from '../screens/DiseasePrediction/PredictionHistoryScreen';
// doctor recommendation
import DoctorRecommendationScreen from '../screens/DoctorRecommendation/DoctorRecommendationScreen';
import DoctorDirectoryScreen from '../screens/DoctorRecommendation/DoctorDirectoryScreen';
import BookAppointmentScreen from '../screens/Appointments/BookAppointmentScreen';
//appointment screen
import MyAppointmentsScreen from '../screens/Appointments/MyAppointmentsScreen';
import DoctorAppointmentsScreen from '../screens/Appointments/DoctorAppointmentsScreen';
import DoctorFollowUpsScreen from '../screens/FollowUps/DoctorFollowUpsScreen';



// Create Stack Navigator
const Stack = createNativeStackNavigator();

const AppNavigator = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        {/* Authentication */}
        <Stack.Screen
          name="Splash"
          component={SplashScreen}
        />

        <Stack.Screen
          name="Register"
          component={RegisterScreen}
        />

        <Stack.Screen
          name="Login"
          component={Login}
        />

        <Stack.Screen
          name="ForgotPassword"
          component={ForgotPasswordScreen}
        />

        {/* Onboarding */}
        <Stack.Screen
          name="PatientOnboarding"
          component={PatientOnboarding}
        />

        <Stack.Screen
          name="DoctorOnboarding"
          component={DoctorOnboarding}
        />

        {/* Dashboards */}
        <Stack.Screen
          name="PatientDashboard"
          component={PatientDashboard}
        />

        <Stack.Screen
          name="DoctorDashboard"
          component={DoctorDashboard}
        />
        <Stack.Screen
          name="AdminDashboard"
          component={AdminDashboard}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="AdminProfile"
          component={AdminProfile}
          options={{ headerShown: false }}
        />

        {/* Patient Profile */}
        <Stack.Screen
          name="PatientProfile"
          component={PatientProfile}
        />
        {/*doctor prodile*/}
       <Stack.Screen
        name="DoctorProfile"
        component={DoctorProfile}
        />

        {/* Change Password */}
        <Stack.Screen
          name="ChangePassword"
          component={ChangePasswordScreen}
        />

        {/* Delete Account */}
        <Stack.Screen
          name="DeleteAccount"
          component={DeleteAccountScreen}
        />

        {/* Medical Records */}
        <Stack.Screen
          name="MedicalRecords"
          component={MedicalRecordsScreen}
        />
        {/* Notifications */}
        <Stack.Screen
          name="Notifications"
          component={NotificationsScreen}
        />
        {/* Disease Prediction */}
        <Stack.Screen
          name="DiseasePrediction"
          component={DiseasePredictionScreen}
        />

        <Stack.Screen
          name="PredictionResult"
          component={PredictionResultScreen}
        />
        <Stack.Screen
          name="PredictionHistory"
          component={PredictionHistoryScreen}
        />
        {/*docctor recommendation */}
        <Stack.Screen
          name="DoctorRecommendation"
          component={DoctorRecommendationScreen}
        />
       <Stack.Screen
          name="DoctorDirectory"
          component={DoctorDirectoryScreen}
        />
        {/* Appointment Booking */}
    <Stack.Screen
      name="BookAppointment"
      component={BookAppointmentScreen}
    />
    {/* my appointments */}
    <Stack.Screen
      name="MyAppointments"
      component={MyAppointmentsScreen}
      options={{ headerShown: false }}
    />

        {/* Doctor Appointments */}
        <Stack.Screen
          name="DoctorAppointments"
          component={DoctorAppointmentsScreen}
          options={{ headerShown: false }}
        />

        {/* Doctor Follow-up Management */}
        <Stack.Screen
          name="DoctorFollowUps"
          component={DoctorFollowUpsScreen}
          options={{ headerShown: false }}
        />
   </Stack.Navigator>
   </NavigationContainer>
  );
};

export default AppNavigator;



