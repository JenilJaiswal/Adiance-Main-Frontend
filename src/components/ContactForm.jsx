"use client";

import React, { useRef, useState } from 'react';
import { useNavigate } from '@/compat/react-router-dom';
import {
  Box,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress
} from '@mui/material';
import Honeypot, { isHoneypotFilled } from './Honeypot';
import BotCheck, { sendLead } from './BotCheck';

const ContactForm = ({ redirectUrl = "/thank-you" }) => {
  const navigate = useNavigate();
  const botRef = useRef(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState(null);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // const handleSubmit = async (e) => {
  //   e.preventDefault();
  //   setIsSubmitting(true);
  //   setSubmitStatus(null);

  //   try {
  //     await sendContactEmail(formData);
  //     navigate(redirectUrl);
  //     // setSubmitStatus('success');
  //     setFormData({
  //       fullName: '',
  //       email: '',
  //       phone: '',
  //       message: ''
  //     });
  //   } catch (error) {
  //     setSubmitStatus('error');
  //   } finally {
  //     setIsSubmitting(false);
  //   }
  // };

  const handleSubmit = async (e) => {
    e.preventDefault();
    // ADI-017: spam bot filled the hidden field. Send and count nothing.
    if (isHoneypotFilled(e)) {
      setSubmitStatus('success');
      return;
    }
    setIsSubmitting(true);
    setSubmitStatus(null);

    try {
      // 1. Contact email (same payload sendContactEmail used to send)
      const emailPayload = {
        name: formData.fullName,
        email: formData.email,
        phone: formData.phone,
        message: formData.message,
        formType: "Adiance Website-(Blog)",
        domain: "Adiance",
      };

      // 2. CRM lead
      const crmPayload = {
        name: formData.fullName, // Blog uses fullName
        mobile: formData.phone,
        email: formData.email,
        company: "N/A",           // Default for blog leads
        location: "N/A",          // Default for blog leads
        clientCategory: "Dealer",
        industryType: "N/A",
        source: "Adiance Website-(Blog)", // Changed source to track origin
        customerType: "Dealer",
        requirement: [],
        customerQuantity: "0", // Default for blog leads,
        domain: "Adiance",
      };

      // 3. Both go through /api/lead, which checks the bot token first
      const token = await botRef.current?.getToken();
      const results = await sendLead(token, [
        { to: "send-email-adiance", body: emailPayload },
        { to: "crm-lead", body: crmPayload },
      ]);
      if (!results.every((r) => r.ok)) throw new Error("Lead API failed");

      // Success Actions
      setFormData({
        fullName: '',
        email: '',
        phone: '',
        message: ''
      });
      
      // Navigate to success/redirect URL
      navigate(redirectUrl);

    } catch (error) {
      console.error("Submission Error:", error);
      // Bot check / rate limit / network messages are written for visitors
      setErrorMessage(error.status ? error.message : '');
      setSubmitStatus('error');
      setIsSubmitting(false);
    } finally {
      botRef.current?.reset();
    }
  };

  return (
    <Box
      sx={{
        backgroundColor: '#f8f9fa',
        borderRadius: '12px',
        padding: '20px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
        maxHeight: '320px',
        overflowY: 'auto',
        pr: 1,
        '&::-webkit-scrollbar': { width: '6px' },
        '&::-webkit-scrollbar-thumb': {
          backgroundColor: '#c7c7c7',
          borderRadius: '8px',
        },
        '&::-webkit-scrollbar-track': { backgroundColor: 'transparent' },
      }}
      justifyContent="center"
      alignItems="center"
    >
      <Typography
        variant="h6"
        sx={{
          fontWeight: 'bold',
          fontSize: '18px',
          color: '#1a1a1a',
          marginBottom: '20px',
          fontFamily: 'Arial, sans-serif',
        }}
      >
        Send Us a{' '}
        <span style={{ color: '#BF0603' }}>Message</span>
      </Typography>

      {submitStatus === 'success' && (
        <Alert severity="success" sx={{ marginBottom: '16px' }}>
          Thank you! Your message has been sent successfully.
        </Alert>
      )}

      {submitStatus === 'error' && (
        <Alert severity="error" sx={{ marginBottom: '16px' }}>
          {errorMessage || 'Sorry, there was an error sending your message. Please try again.'}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit}>
        <Honeypot />
        <TextField
          fullWidth
          name="fullName"
          label="Full name"
          value={formData.fullName}
          onChange={handleInputChange}
          required
          sx={{
            marginBottom: '16px',
            '& .MuiOutlinedInput-root': {
              backgroundColor: '#ffffff',
              borderRadius: '8px',
            },
            '& .MuiInputLabel-root': {
              fontSize: '14px',
            },
            '& .MuiOutlinedInput-input': {
              fontSize: '14px',
              padding: '12px 14px',
            },
          }}
        />

        <TextField
          fullWidth
          name="email"
          type="email"
          label="Email Address"
          value={formData.email}
          onChange={handleInputChange}
          required
          sx={{
            marginBottom: '16px',
            '& .MuiOutlinedInput-root': {
              backgroundColor: '#ffffff',
              borderRadius: '8px',
            },
            '& .MuiInputLabel-root': {
              fontSize: '14px',
            },
            '& .MuiOutlinedInput-input': {
              fontSize: '14px',
              padding: '12px 14px',
            },
          }}
        />

        <TextField
          fullWidth
          name="phone"
          label="Phone Number"
          value={formData.phone}
          onChange={handleInputChange}
          required
          sx={{
            marginBottom: '16px',
            '& .MuiOutlinedInput-root': {
              backgroundColor: '#ffffff',
              borderRadius: '8px',
            },
            '& .MuiInputLabel-root': {
              fontSize: '14px',
            },
            '& .MuiOutlinedInput-input': {
              fontSize: '14px',
              padding: '12px 14px',
            },
          }}
        />

        <TextField
          fullWidth
          name="message"
          label="Write your message"
          value={formData.message}
          onChange={handleInputChange}
          multiline
          rows={4}
          sx={{
            marginBottom: '20px',
            '& .MuiOutlinedInput-root': {
              backgroundColor: '#ffffff',
              borderRadius: '8px',
            },
            '& .MuiInputLabel-root': {
              fontSize: '14px',
            },
            '& .MuiOutlinedInput-input': {
              fontSize: '14px',
              padding: '12px 14px',
            },
          }}
        />

        <BotCheck ref={botRef} action="blog_contact" style={{ marginBottom: '12px' }} />

        <Button
          type="submit"
          // fullWidth
          variant="contained"
          justifyContent="center"
          alignItems="center"
          disabled={isSubmitting}
          sx={{
            backgroundColor: '#BF0603',
            color: '#ffffff',
            padding: '12px 24px',
            fontSize: '14px',
            fontWeight: '600',
            borderRadius: '8px',
            textTransform: 'none',
            '&:hover': {
              backgroundColor: '#850606ff',
            },
            '&:disabled': {
              backgroundColor: '#cccccc',
            },
          }}
        >
          {isSubmitting ? (
            <CircularProgress size={20} color="inherit" />
          ) : (
            'Submit'
          )}
        </Button>
      </Box>
    </Box>
  );
};

export default ContactForm;