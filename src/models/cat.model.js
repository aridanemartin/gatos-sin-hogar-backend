import db from '../db/db_connection.js';
import {
    uploadImage,
    getImage,
    deleteImage
} from '../services/imageService.js';

// `picture` is a blob flag: an empty buffer means the cat has no photo.
const hasPicture = (picture) => Boolean(picture && picture.length > 0);

export class CatModel {
    /** Every cat, passed away included, for the volunteers' panel. */
    static async getAdminList() {
        try {
            const [rows] = await db.query(
                `SELECT cat.id, cat.name, cat.gender, cat.birth_date, cat.has_passed_away,
                        cat.picture, cat.description, location.name AS location_name
                 FROM cat LEFT JOIN location ON location.id = cat.location_id
                 ORDER BY cat.name`
            );
            const withPhoto = rows.filter((cat) => hasPicture(cat.picture)).map((cat) => cat.id);
            const pictures = await CatModel.getImages(withPhoto);

            return rows.map((cat) => ({
                ...cat,
                picture: pictures[cat.id] || null,
                has_description: Boolean(cat.description && cat.description.trim()),
                description: undefined
            }));
        } catch (error) {
            console.error('Error fetching admin cat list:', error);
            throw error;
        }
    }

    static async getAll(req) {
        try {
            const { currentPage, itemsPerPage, offset } = req.pagination;

            // The public list only shows cats that are still alive.
            const countQuery =
                'SELECT COUNT(*) as totalCount FROM cat WHERE has_passed_away = 0';
            const countResult = await db.query(countQuery);
            const totalCount = countResult[0][0].totalCount;
            const totalPages = Math.ceil(totalCount / itemsPerPage);

            const dataQuery = `SELECT * FROM cat WHERE has_passed_away = 0 ORDER BY id LIMIT ${itemsPerPage} OFFSET ${offset}`;
            const cats = await db.query(dataQuery);

            const catIds = cats[0].map((cat) => cat.id);
            const catPictures = await CatModel.getImages(catIds);

            for (const cat of cats[0]) {
                cat.picture = catPictures[cat.id] || null;
            }

            const result = {
                data: cats[0],
                pagination: {
                    currentPage,
                    itemsPerPage,
                    totalCount,
                    totalPages
                }
            };

            return result;
        } catch (error) {
            console.error('Error fetching cats:', error);
            throw error;
        }
    }

    static async getById(id) {
        try {
            const cat = await db.query('SELECT * FROM cat WHERE id = ?', [id]);

            if (cat[0][0] && hasPicture(cat[0][0].picture)) {
                const catPicture = await getImage(id);
                cat[0][0].picture = catPicture;
            } else if (cat[0][0]) {
                cat[0][0].picture = null;
            }

            return cat[0][0];
        } catch (error) {
            console.error('Error fetching cat:', error);
            throw error;
        }
    }

    static async create({
        name,
        gender,
        birthDate,
        locationId,
        breedId,
        hasChip,
        picture,
        description,
        personality,
        hasPassedAway,
        spayedNeutered,
        hasLeukemia,
        medicalConditions,
        dietaryNeeds,
        clinicId
    }) {
        try {
            const query = `INSERT INTO cat (name, gender, birth_date, location_id, breed_id, has_chip, picture, description, personality, has_passed_away, spayed_neutered, has_leukemia, medical_conditions, dietary_needs, clinic_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

            const values = [
                name,
                gender,
                // An empty date from the form means "unknown", not ''.
                birthDate || null,
                locationId,
                breedId,
                hasChip,
                picture,
                description,
                personality,
                hasPassedAway,
                spayedNeutered,
                hasLeukemia,
                medicalConditions,
                dietaryNeeds,
                clinicId
            ];

            const cat = await db.query(query, values);
            return cat[0];
        } catch (error) {
            console.error('Error creating cat:', error);
            throw error;
        }
    }

    static async update(id, input) {
        const {
            name,
            gender,
            birthDate,
            locationId,
            breedId,
            hasChip,
            description,
            personality,
            hasPassedAway,
            spayedNeutered,
            hasLeukemia,
            medicalConditions,
            dietaryNeeds,
            clinicId
        } = input;
        // `picture` is owned by the upload/delete image routes, not by edits.

        try {
            const query = `UPDATE cat SET name = ?, gender = ?, birth_date = ?, location_id = ?, breed_id = ?, has_chip = ?, description = ?, personality = ?, has_passed_away = ?, spayed_neutered = ?, has_leukemia = ?, medical_conditions = ?, dietary_needs = ?, clinic_id = ? WHERE id = ?`;

            const values = [
                name,
                gender,
                // An empty date from the form means "unknown", not ''.
                birthDate || null,
                locationId,
                breedId,
                hasChip,
                description,
                personality,
                hasPassedAway,
                spayedNeutered,
                hasLeukemia,
                medicalConditions,
                dietaryNeeds,
                clinicId,
                id
            ];

            const response = await db.query(query, values);

            if (response[0].affectedRows == 0) return null;
            return CatModel.getById(id);
        } catch (error) {
            console.error('Error updating cat:', error);
            throw error;
        }
    }

    static async delete(id) {
        try {
            // Remove the photo too, or it stays in the bucket for ever.
            const [rows] = await db.query('SELECT picture FROM cat WHERE id = ?', [id]);
            if (rows[0] && hasPicture(rows[0].picture)) await deleteImage(id);

            const response = await db.query('DELETE FROM cat WHERE id = ?', [
                id
            ]);
            return response[0].affectedRows > 0;
        } catch (error) {
            console.error('Error deleting cat:', error);
            throw error;
        }
    }

    static async uploadImage(req, id) {
        try {
            const imageUrl = await uploadImage(req.file, id);
            // Mark the cat as having a photo so lists sign its URL.
            await db.query('UPDATE cat SET picture = ? WHERE id = ?', [
                `images/${id}`,
                id
            ]);
            return { imageUrl };
        } catch (error) {
            throw error;
        }
    }

    static async getImage(id) {
        try {
            const cat = await db.query('SELECT picture FROM cat WHERE id = ?', [
                id
            ]);
            if (!cat[0][0] || !hasPicture(cat[0][0].picture)) {
                return null;
            }

            const r2ImageSignedUrl = await getImage(id);
            return r2ImageSignedUrl;
        } catch (error) {
            throw error;
        }
    }

    static async getImages(ids) {
        // An empty page (e.g. past the last one) would build `IN ()`.
        if (ids.length === 0) return {};
        const placeholders = ids.map(() => '?').join(',');
        const query = `SELECT id, picture FROM cat WHERE id IN (${placeholders})`;
        const cats = await db.query(query, ids);

        const imageUrls = {};
        for (const cat of cats[0]) {
            if (hasPicture(cat.picture)) {
                try {
                    const r2ImageSignedUrl = await getImage(cat.id);
                    imageUrls[cat.id] = r2ImageSignedUrl;
                } catch (error) {
                    console.error(
                        `Error fetching image for cat ${cat.id}:`,
                        error
                    );
                }
            }
        }

        return imageUrls;
    }

    static async deleteImage(id) {
        try {
            const data = await deleteImage(id);
            await db.query("UPDATE cat SET picture = '' WHERE id = ?", [id]);
            return data;
        } catch (error) {
            console.error('Error deleting image:', error);
            throw error;
        }
    }
}
